"use client"

import { useEffect, useState, useTransition } from "react"
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Loader2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Tag,
  User,
  X,
} from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  archiveTaskAction,
  getTaskByIdAction,
  listTaskHistoryAction,
  restoreTaskAction,
  updateTaskAction,
} from "@/modules/tasks/actions"
import { formatDateTimeInVietnam } from "@/modules/tasks/date"
import {
  getTasksMessages,
  translateTaskErrorResult,
} from "@/modules/tasks/messages"
import {
  TASK_DESCRIPTION_MAX_LENGTH,
  TASK_LABEL_MAX_LENGTH,
  TASK_LABELS_MAX_COUNT,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TASK_TITLE_MAX_LENGTH,
  TASK_TYPES,
  type TaskChecklistItemDTO,
  type TaskCommentDTO,
  type TaskDetailDTO,
  type TaskPriority,
  type TaskStatus,
  type TaskType,
} from "@/modules/tasks/types"

import { TaskDueDateBadge, TaskStatusBadge, TaskTypeBadge } from "./task-badge"
import { TaskAgentField } from "./task-agent-field"
import { TaskChecklist } from "./task-checklist"
import { TaskComments } from "./task-comments"
import { TaskHistory } from "./task-history"

export type TaskDetailProps = {
  locale: Locale
  initialTask: TaskDetailDTO
  availableLabels: string[]
  returnTo: string
  todayDate: string
}

type DraftState = {
  title: string
  description: string
  assignedAgent: string | null
  type: TaskType
  status: TaskStatus
  priority: TaskPriority
  dueDate: string | null
  labels: string[]
}

function taskToDraft(task: TaskDetailDTO): DraftState {
  return {
    title: task.title,
    description: task.description,
    assignedAgent: task.assignedAgent,
    type: task.type,
    status: task.status,
    priority: task.priority,
    dueDate: task.dueDate,
    labels: [...task.labels],
  }
}

function areLabelsEqual(a: string[], b: string[]) {
  if (a.length !== b.length) return false
  const sortedA = [...a].sort()
  const sortedB = [...b].sort()
  return sortedA.every((val, idx) => val === sortedB[idx])
}

function isDraftDifferent(draft: DraftState, task: TaskDetailDTO) {
  if (draft.title.trim() !== task.title.trim()) return true
  if ((draft.description || "").trim() !== (task.description || "").trim()) {
    return true
  }
  if (draft.assignedAgent !== task.assignedAgent) return true
  if (draft.type !== task.type) return true
  if (draft.status !== task.status) return true
  if (draft.priority !== task.priority) return true
  if ((draft.dueDate || null) !== (task.dueDate || null)) return true
  if (!areLabelsEqual(draft.labels, task.labels)) return true
  return false
}

export function TaskDetail({
  locale,
  initialTask,
  availableLabels,
  returnTo,
  todayDate,
}: TaskDetailProps) {
  const router = useRouter()
  const t = getTasksMessages(locale)

  const [task, setTask] = useState<TaskDetailDTO>(initialTask)
  const [draft, setDraft] = useState<DraftState>(() => taskToDraft(initialTask))
  const [isSaving, setIsSaving] = useState(false)
  const [isPending, startTransition] = useTransition()

  // Synchronize when parent passes fresh task props while preserving active unsaved draft
  const [prevInitialTask, setPrevInitialTask] = useState(initialTask)
  if (initialTask !== prevInitialTask) {
    setPrevInitialTask(initialTask)
    setTask(initialTask)
    setDraft((currentDraft) => {
      if (isDraftDifferent(currentDraft, prevInitialTask)) {
        // User has an active draft, keep it!
        return currentDraft
      }
      return taskToDraft(initialTask)
    })
  }

  // Banners & alerts
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [hasConflict, setHasConflict] = useState(false)
  const [historySyncError, setHistorySyncError] = useState<string | null>(null)
  const [isSyncingHistory, setIsSyncingHistory] = useState(false)

  // Dialog triggers
  const [showConflictDiscardDialog, setShowConflictDiscardDialog] =
    useState(false)
  const [showDoneWarningDialog, setShowDoneWarningDialog] = useState(false)
  const [showLeaveDiscardDialog, setShowLeaveDiscardDialog] = useState(false)
  const [showArchiveDialog, setShowArchiveDialog] = useState(false)
  const [showRestoreDialog, setShowRestoreDialog] = useState(false)

  // Label input state inside attributes
  const [labelInput, setLabelInput] = useState("")

  const isArchived = Boolean(task.archivedAt)
  const isDirty = isDraftDifferent(draft, task)
  const checklistTotal = task.checklist.length
  const checklistDone = task.checklist.filter((i) => i.completed).length
  const hasIncompleteChecklist = checklistDone < checklistTotal

  // beforeunload warning when dirty
  useEffect(() => {
    if (!isDirty) return

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ""
    }

    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [isDirty])

  function handleDraftChange<K extends keyof DraftState>(
    field: K,
    value: DraftState[K]
  ) {
    if (isArchived) return
    setStatusMessage(null)
    setErrorMessage(null)
    setDraft((prev) => ({ ...prev, [field]: value }))
  }

  function handleAddLabel(raw: string) {
    const trimmed = raw.trim()
    if (!trimmed || isArchived) return
    if (draft.labels.length >= TASK_LABELS_MAX_COUNT) return
    if (draft.labels.some((l) => l.toLowerCase() === trimmed.toLowerCase())) {
      setLabelInput("")
      return
    }
    handleDraftChange("labels", [
      ...draft.labels,
      trimmed.slice(0, TASK_LABEL_MAX_LENGTH),
    ])
    setLabelInput("")
  }

  function handleRemoveLabel(labelToRemove: string) {
    if (isArchived) return
    handleDraftChange(
      "labels",
      draft.labels.filter((l) => l !== labelToRemove)
    )
  }

  function handleDiscardChanges() {
    setDraft(taskToDraft(task))
    setErrorMessage(null)
    setStatusMessage(null)
    setHasConflict(false)
  }

  async function executeSave() {
    const trimmedTitle = draft.title.trim()
    if (!trimmedTitle) {
      setErrorMessage(t.errors.validation.TITLE_REQUIRED)
      return
    }

    setIsSaving(true)
    setErrorMessage(null)
    setStatusMessage(null)

    try {
      const res = await updateTaskAction(task.id, {
        expectedVersion: task.version,
        title: trimmedTitle,
        description: draft.description,
        assignedAgent: draft.assignedAgent,
        type: draft.type,
        status: draft.status,
        priority: draft.priority,
        dueDate: draft.dueDate,
        labels: draft.labels,
      })

      if (!res.ok) {
        if (res.code === "CONFLICT") {
          setHasConflict(true)
        } else {
          setErrorMessage(translateTaskErrorResult(res, locale))
        }
        // KEEP DRAFT on conflict or validation error!
        return
      }

      // Success
      setTask(res.data)
      setDraft(taskToDraft(res.data))
      setHasConflict(false)
      setStatusMessage(t.detail.savedSuccess)
    } catch {
      setErrorMessage(t.errors.network)
    } finally {
      setIsSaving(false)
    }
  }

  function handleSaveClick() {
    if (!isDirty || isSaving || isArchived) return

    // Warning if changing to done with incomplete checklist
    if (
      draft.status === "done" &&
      task.status !== "done" &&
      hasIncompleteChecklist
    ) {
      setShowDoneWarningDialog(true)
      return
    }

    executeSave()
  }

  async function handleReloadLatest() {
    if (isDirty) {
      setShowConflictDiscardDialog(true)
      return
    }
    await performReloadLatest()
  }

  async function performReloadLatest() {
    setIsSaving(true)
    try {
      const res = await getTaskByIdAction(task.id)
      if (res.ok) {
        setTask(res.data)
        setDraft(taskToDraft(res.data))
        setHasConflict(false)
        setShowConflictDiscardDialog(false)
        setStatusMessage(null)
        setErrorMessage(null)
      } else {
        setErrorMessage(translateTaskErrorResult(res, locale))
      }
    } catch {
      setErrorMessage(t.errors.network)
    } finally {
      setIsSaving(false)
    }
  }

  function handleBackNavigation(e: React.MouseEvent) {
    if (isDirty) {
      e.preventDefault()
      setShowLeaveDiscardDialog(true)
    }
  }

  async function handleConfirmArchive() {
    startTransition(async () => {
      try {
        const res = await archiveTaskAction(task.id, {
          expectedVersion: task.version,
        })
        if (!res.ok) {
          if (res.code === "CONFLICT") {
            setHasConflict(true)
          } else {
            setErrorMessage(translateTaskErrorResult(res, locale))
          }
          return
        }
        setTask(res.data)
        setDraft(taskToDraft(res.data))
        setShowArchiveDialog(false)
      } catch {
        setErrorMessage(t.errors.network)
      }
    })
  }

  async function handleConfirmRestore() {
    startTransition(async () => {
      try {
        const res = await restoreTaskAction(task.id, {
          expectedVersion: task.version,
        })
        if (!res.ok) {
          if (res.code === "CONFLICT") {
            setHasConflict(true)
          } else {
            setErrorMessage(translateTaskErrorResult(res, locale))
          }
          return
        }
        setTask(res.data)
        setDraft(taskToDraft(res.data))
        setShowRestoreDialog(false)
      } catch {
        setErrorMessage(t.errors.network)
      }
    })
  }

  async function syncHistoryBackground() {
    setIsSyncingHistory(true)
    setHistorySyncError(null)
    try {
      const histRes = await listTaskHistoryAction(task.id, {
        page: 1,
        pageSize: task.history.pageSize,
      })
      if (histRes.ok) {
        setTask((prev) => ({
          ...prev,
          history: histRes.data,
        }))
        setHistorySyncError(null)
      } else {
        const errMsg =
          translateTaskErrorResult(histRes, locale) || t.history.syncError
        setHistorySyncError(errMsg)
      }
    } catch {
      setHistorySyncError(t.history.syncError || t.errors.network)
    } finally {
      setIsSyncingHistory(false)
    }
  }

  // Callbacks from checklist & comments mutations
  async function handleChecklistMutated(
    updatedChecklist: TaskChecklistItemDTO[],
    newVersion: number
  ) {
    setTask((prev) => ({
      ...prev,
      checklist: updatedChecklist,
      checklistTotal: updatedChecklist.length,
      checklistDone: updatedChecklist.filter((i) => i.completed).length,
      version: newVersion,
    }))

    // Synchronize history after checklist mutation with retryable error handling
    await syncHistoryBackground()
  }

  async function handleCommentAdded(
    newComment: TaskCommentDTO,
    newVersion: number
  ) {
    setTask((prev) => ({
      ...prev,
      commentCount: prev.commentCount + 1,
      version: newVersion,
    }))

    // Synchronize history after comment added with retryable error handling
    await syncHistoryBackground()
  }

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-4 md:px-6 md:py-6 lg:px-8">
      {/* Top Header / Breadcrumb navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={returnTo}
          onClick={handleBackNavigation}
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "h-9 gap-2 text-xs font-medium text-muted-foreground hover:text-foreground"
          )}
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span>{t.backToTasks}</span>
        </Link>

        {/* Header Action Buttons */}
        <div className="flex items-center gap-2">
          {isArchived ? (
            <Button
              type="button"
              variant="default"
              size="sm"
              disabled={isPending}
              onClick={() => setShowRestoreDialog(true)}
              className="h-9 gap-1.5 px-3 text-xs font-semibold"
            >
              <RotateCcw className="size-4" />
              <span>{t.detail.restoreButton}</span>
            </Button>
          ) : (
            <>
              {isDirty ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSaving}
                  onClick={handleDiscardChanges}
                  className="h-9 px-3 text-xs"
                >
                  {t.detail.cancelButton}
                </Button>
              ) : null}

              <Button
                type="button"
                variant="default"
                size="sm"
                disabled={!isDirty || isSaving}
                onClick={handleSaveClick}
                className="h-9 gap-1.5 px-4 text-xs font-semibold"
              >
                {isSaving ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                <span>
                  {isSaving ? t.detail.savingButton : t.detail.saveButton}
                </span>
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      aria-label="More actions"
                      className="size-9 bg-card"
                    />
                  }
                >
                  <MoreHorizontal className="size-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    disabled={isDirty || isSaving}
                    onClick={() => setShowArchiveDialog(true)}
                    className="gap-2 text-destructive focus:text-destructive"
                  >
                    <Archive className="size-4" />
                    <span>{t.detail.archiveButton}</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </div>
      </div>

      {/* Archived Read-only Banner */}
      {isArchived ? (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/60 p-4 text-sm text-muted-foreground"
        >
          <div className="flex items-center gap-2">
            <Archive className="size-4.5 shrink-0 text-muted-foreground" />
            <span>{t.detail.archivedBanner}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowRestoreDialog(true)}
            className="h-8 shrink-0 gap-1.5 bg-background px-3 text-xs"
          >
            <RotateCcw className="size-3.5" />
            <span>{t.detail.restoreButton}</span>
          </Button>
        </div>
      ) : null}

      {/* Status Success Banner */}
      {statusMessage ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-chart-2/40 bg-chart-2/10 p-3.5 text-sm font-medium text-chart-2"
        >
          <Check className="size-4.5 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      ) : null}

      {/* Error Banner */}
      {errorMessage ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-sm font-medium text-destructive"
        >
          <AlertCircle className="size-4.5 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {/* Conflict Alert Banner */}
      {hasConflict ? (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm"
        >
          <div className="flex items-center gap-2 font-semibold text-destructive">
            <AlertCircle className="size-4.5 shrink-0" />
            <span>{t.detail.conflictTitle}</span>
          </div>
          <p className="text-destructive/90">
            {t.detail.conflictDescription}{" "}
            {t.detail.conflictKeepDraftExplanation}
          </p>
          <div className="mt-1 flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleReloadLatest}
              className="h-8 gap-1.5 border-destructive/40 bg-background text-xs font-semibold text-foreground hover:bg-muted"
            >
              <RefreshCw className="size-3.5" />
              <span>{t.detail.reloadLatestButton}</span>
            </Button>
          </div>
        </div>
      ) : null}

      {/* Main 2-Column Responsive Layout (Desktop 2-col, Mobile 1-col) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px] xl:grid-cols-[1fr_340px]">
        {/* Left Column: Title, Description, Checklist, Comments, History */}
        <div className="flex flex-col gap-6">
          {/* Header Ticket Key + Editable Title */}
          <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-sm font-bold tracking-tight text-muted-foreground">
                {task.ticketKey}
              </span>
              <TaskTypeBadge type={draft.type} locale={locale} />
              <TaskStatusBadge status={draft.status} locale={locale} />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="task-title-input" className="sr-only">
                {t.detail.titleLabel}
              </label>
              <Input
                id="task-title-input"
                type="text"
                value={draft.title}
                disabled={isArchived || isSaving}
                maxLength={TASK_TITLE_MAX_LENGTH}
                placeholder={t.detail.titlePlaceholder}
                onChange={(e) => handleDraftChange("title", e.target.value)}
                className="h-auto border-none bg-transparent p-0 text-xl font-bold tracking-tight text-foreground shadow-none focus-visible:ring-1 focus-visible:ring-ring sm:text-2xl"
              />
            </div>

            <TaskAgentField
              locale={locale}
              value={draft.assignedAgent ?? ""}
              disabled={isArchived || isSaving}
              onChange={(value) =>
                handleDraftChange("assignedAgent", value || null)
              }
            />

            {/* Description Area */}
            <div className="mt-2 flex flex-col gap-1.5">
              <label
                htmlFor="task-description-input"
                className="text-xs font-semibold text-muted-foreground"
              >
                {t.detail.descriptionLabel}
              </label>
              <textarea
                id="task-description-input"
                value={draft.description}
                disabled={isArchived || isSaving}
                maxLength={TASK_DESCRIPTION_MAX_LENGTH}
                placeholder={t.detail.descriptionPlaceholder}
                rows={5}
                onChange={(e) =>
                  handleDraftChange("description", e.target.value)
                }
                className="w-full resize-y rounded-lg border border-input bg-background p-3 text-sm text-foreground transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
              />
            </div>
          </section>

          {/* Checklist Component */}
          <TaskChecklist
            locale={locale}
            taskId={task.id}
            version={task.version}
            archived={isArchived}
            isDraftDirty={isDirty}
            checklist={task.checklist}
            onChecklistMutated={handleChecklistMutated}
            onError={(msg) => setErrorMessage(msg)}
            onConflict={() => setHasConflict(true)}
          />

          {/* Comments Component */}
          <TaskComments
            locale={locale}
            taskId={task.id}
            version={task.version}
            archived={isArchived}
            isDraftDirty={isDirty}
            initialComments={task.comments}
            initialPagination={task.commentsPagination}
            onCommentAdded={handleCommentAdded}
            onError={(msg) => setErrorMessage(msg)}
            onConflict={() => setHasConflict(true)}
          />

          {/* History Component */}
          <TaskHistory
            locale={locale}
            taskId={task.id}
            initialHistory={task.history}
            syncError={historySyncError}
            onRetrySync={syncHistoryBackground}
            isSyncing={isSyncingHistory}
          />
        </div>

        {/* Right Column: Attributes & Details Card */}
        <aside className="flex flex-col gap-4">
          <Card className="rounded-xl border-border bg-card">
            <CardHeader className="border-b border-border/80 pb-3">
              <CardTitle className="text-sm font-semibold">
                {t.detail.attributesSectionTitle}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 pt-4 text-xs">
              {/* Status */}
              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-muted-foreground">
                  {t.detail.statusLabel}
                </label>
                <select
                  aria-label={t.detail.statusLabel}
                  value={draft.status}
                  disabled={isArchived || isSaving}
                  onChange={(e) =>
                    handleDraftChange("status", e.target.value as TaskStatus)
                  }
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                >
                  {TASK_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {t.statuses[st]}
                    </option>
                  ))}
                </select>
              </div>

              {/* Priority */}
              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-muted-foreground">
                  {t.detail.priorityLabel}
                </label>
                <select
                  aria-label={t.detail.priorityLabel}
                  value={draft.priority}
                  disabled={isArchived || isSaving}
                  onChange={(e) =>
                    handleDraftChange(
                      "priority",
                      e.target.value as TaskPriority
                    )
                  }
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                >
                  {TASK_PRIORITIES.map((pr) => (
                    <option key={pr} value={pr}>
                      {t.priorities[pr]}
                    </option>
                  ))}
                </select>
              </div>

              {/* Type */}
              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-muted-foreground">
                  {t.detail.typeLabel}
                </label>
                <select
                  aria-label={t.detail.typeLabel}
                  value={draft.type}
                  disabled={isArchived || isSaving}
                  onChange={(e) =>
                    handleDraftChange("type", e.target.value as TaskType)
                  }
                  className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                >
                  {TASK_TYPES.map((tp) => (
                    <option key={tp} value={tp}>
                      {t.types[tp]}
                    </option>
                  ))}
                </select>
              </div>

              {/* Due Date */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="font-semibold text-muted-foreground">
                    {t.detail.dueDateLabel}
                  </label>
                  {draft.dueDate && !isArchived ? (
                    <button
                      type="button"
                      onClick={() => handleDraftChange("dueDate", null)}
                      className="text-[11px] text-muted-foreground underline hover:text-foreground"
                    >
                      {t.detail.clearDueDate}
                    </button>
                  ) : null}
                </div>
                <Input
                  type="date"
                  aria-label={t.detail.dueDateLabel}
                  value={draft.dueDate ?? ""}
                  disabled={isArchived || isSaving}
                  onChange={(e) =>
                    handleDraftChange("dueDate", e.target.value || null)
                  }
                  className="h-9 w-full bg-background text-xs"
                />
                {draft.dueDate ? (
                  <div className="mt-1">
                    <TaskDueDateBadge
                      dueDate={draft.dueDate}
                      status={draft.status}
                      todayDate={todayDate}
                      locale={locale}
                    />
                  </div>
                ) : null}
              </div>

              {/* Labels */}
              <div className="flex flex-col gap-1.5">
                <label className="font-semibold text-muted-foreground">
                  {t.detail.labelsLabel} ({draft.labels.length}/
                  {TASK_LABELS_MAX_COUNT})
                </label>

                {draft.labels.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 py-1">
                    {draft.labels.map((lbl) => (
                      <span
                        key={lbl}
                        className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground"
                      >
                        <Tag className="size-3 text-muted-foreground" />
                        <span>{lbl}</span>
                        {!isArchived && (
                          <button
                            type="button"
                            onClick={() => handleRemoveLabel(lbl)}
                            className="inline-flex size-4 items-center justify-center rounded text-muted-foreground hover:text-destructive"
                          >
                            <X className="size-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                ) : null}

                {!isArchived && draft.labels.length < TASK_LABELS_MAX_COUNT ? (
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="text"
                        value={labelInput}
                        maxLength={TASK_LABEL_MAX_LENGTH}
                        placeholder={t.detail.addLabel}
                        onChange={(e) => setLabelInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault()
                            handleAddLabel(labelInput)
                          }
                        }}
                        className="h-8 flex-1 bg-background text-xs"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="icon-xs"
                        disabled={!labelInput.trim()}
                        onClick={() => handleAddLabel(labelInput)}
                        className="size-8 shrink-0 bg-background"
                      >
                        <Plus className="size-3.5" />
                      </Button>
                    </div>

                    {availableLabels.filter((l) => !draft.labels.includes(l))
                      .length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1 pt-1">
                        {availableLabels
                          .filter((l) => !draft.labels.includes(l))
                          .slice(0, 5)
                          .map((suggestion) => (
                            <button
                              key={suggestion}
                              type="button"
                              onClick={() => handleAddLabel(suggestion)}
                              className="rounded border border-border/70 bg-muted/40 px-1.5 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                            >
                              +{suggestion}
                            </button>
                          ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </CardContent>
          </Card>

          {/* Owner & Dates Card */}
          <Card className="rounded-xl border-border bg-card">
            <CardContent className="flex flex-col gap-3 p-4 text-xs">
              <div className="flex items-center justify-between text-muted-foreground">
                <span className="flex items-center gap-1.5 font-semibold">
                  <User className="size-3.5" />
                  <span>{t.detail.ownerSectionTitle}</span>
                </span>
                <span className="font-medium text-foreground">
                  {task.ownerName} ({t.detail.ownerYou})
                </span>
              </div>

              <div className="flex items-center justify-between text-muted-foreground">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Clock className="size-3.5" />
                  <span>{t.detail.createdDateLabel}</span>
                </span>
                <span className="text-foreground tabular-nums">
                  {formatDateTimeInVietnam(task.createdAt, locale)}
                </span>
              </div>

              <div className="flex items-center justify-between text-muted-foreground">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Calendar className="size-3.5" />
                  <span>{t.detail.updatedDateLabel}</span>
                </span>
                <span className="text-foreground tabular-nums">
                  {formatDateTimeInVietnam(task.updatedAt, locale)}
                </span>
              </div>

              {task.archivedAt ? (
                <div className="flex items-center justify-between text-muted-foreground">
                  <span className="flex items-center gap-1.5 font-semibold text-destructive">
                    <Archive className="size-3.5" />
                    <span>{t.detail.archivedDateLabel}</span>
                  </span>
                  <span className="text-destructive tabular-nums">
                    {formatDateTimeInVietnam(task.archivedAt, locale)}
                  </span>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </aside>
      </div>

      {/* Dialog: Confirm Discard Draft on Reload */}
      <Dialog
        open={showConflictDiscardDialog}
        onOpenChange={setShowConflictDiscardDialog}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.detail.confirmReloadDiscardTitle}</DialogTitle>
            <DialogDescription>
              {t.detail.confirmReloadDiscardDescription}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowConflictDiscardDialog(false)}
            >
              {t.detail.keepEditingDraftButton}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => performReloadLatest()}
            >
              {t.detail.confirmDiscardDraftButton}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Confirm Incomplete Checklist when Marking Done */}
      <Dialog
        open={showDoneWarningDialog}
        onOpenChange={setShowDoneWarningDialog}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.detail.doneChecklistWarningTitle}</DialogTitle>
            <DialogDescription>
              {t.detail.doneChecklistWarningDescription(
                checklistTotal - checklistDone
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowDoneWarningDialog(false)}
            >
              {t.detail.doneChecklistCancel}
            </Button>
            <Button
              type="button"
              variant="default"
              onClick={() => {
                setShowDoneWarningDialog(false)
                executeSave()
              }}
            >
              {t.detail.doneChecklistConfirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Confirm Discard on Leaving Page */}
      <Dialog
        open={showLeaveDiscardDialog}
        onOpenChange={setShowLeaveDiscardDialog}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t.detail.dirtyLeaveConfirm}</DialogTitle>
            <DialogDescription>
              {t.createDialog.discardConfirm.message}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowLeaveDiscardDialog(false)}
            >
              {t.createDialog.discardConfirm.keepEditing}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => router.push(returnTo)}
            >
              {t.createDialog.discardConfirm.discard}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Confirm Archive */}
      <Dialog open={showArchiveDialog} onOpenChange={setShowArchiveDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t.detail.archiveActionConfirmTitle(task.ticketKey)}
            </DialogTitle>
            <DialogDescription>
              {t.detail.archiveActionConfirmDescription}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setShowArchiveDialog(false)}
            >
              {t.confirmArchive.cancel}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isPending}
              onClick={handleConfirmArchive}
            >
              {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              <span>{t.confirmArchive.confirm}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Confirm Restore */}
      <Dialog open={showRestoreDialog} onOpenChange={setShowRestoreDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t.detail.restoreActionConfirmTitle(task.ticketKey)}
            </DialogTitle>
            <DialogDescription>
              {t.detail.restoreActionConfirmDescription}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => setShowRestoreDialog(false)}
            >
              {t.confirmRestore.cancel}
            </Button>
            <Button
              type="button"
              variant="default"
              disabled={isPending}
              onClick={handleConfirmRestore}
            >
              {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              <span>{t.confirmRestore.confirm}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
