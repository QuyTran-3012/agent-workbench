"use client"

import { AlertCircle, CheckCircle2, LoaderCircle, Plus, X } from "lucide-react"
import { useRouter } from "next/navigation"
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react"

import { TaskAgentField } from "./task-agent-field"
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
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { createTaskAction } from "@/modules/tasks/actions"
import {
  getTasksMessages,
  translateTaskErrorResult,
  translateTaskValidationCode,
} from "@/modules/tasks/messages"
import {
  TASK_DESCRIPTION_MAX_LENGTH,
  TASK_LABELS_MAX_COUNT,
  TASK_LABEL_MAX_LENGTH,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TASK_TITLE_MAX_LENGTH,
  TASK_TYPES,
  type TaskDetailDTO,
  type TaskPriority,
  type TaskStatus,
  type TaskType,
} from "@/modules/tasks/types"
import {
  CreateTaskInputSchema,
  validateWithSchema,
} from "@/modules/tasks/validation"

export type TaskCreateDialogProps = {
  locale: Locale
  availableLabels?: string[]
  open?: boolean
  onOpenChange?: (open: boolean) => void
  trigger?: React.ReactNode
  onCreated?: (task: TaskDetailDTO) => void
  triggerClassName?: string
}

export function TaskCreateDialog({
  locale,
  availableLabels = [],
  open: controlledOpen,
  onOpenChange,
  trigger,
  onCreated,
  triggerClassName,
}: TaskCreateDialogProps) {
  const router = useRouter()
  const t = getTasksMessages(locale)
  const titleInputRef = useRef<HTMLInputElement>(null)
  const keepEditingButtonRef = useRef<HTMLButtonElement>(null)
  const submitLockRef = useRef(false)

  const [internalOpen, setInternalOpen] = useState(false)
  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : internalOpen

  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [assignedAgent, setAssignedAgent] = useState("")
  const [type, setType] = useState<TaskType>("task")
  const [status, setStatus] = useState<TaskStatus>("to_do")
  const [priority, setPriority] = useState<TaskPriority>("medium")
  const [dueDate, setDueDate] = useState("")
  const [labels, setLabels] = useState<string[]>([])
  const [labelDraft, setLabelDraft] = useState("")

  const [isPending, setIsPending] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false)
  const [createdTask, setCreatedTask] = useState<TaskDetailDTO | null>(null)

  const isDirty =
    createdTask === null &&
    (title !== "" ||
      description !== "" ||
      assignedAgent !== "" ||
      type !== "task" ||
      status !== "to_do" ||
      priority !== "medium" ||
      dueDate !== "" ||
      labels.length > 0 ||
      labelDraft.trim() !== "")

  function setDialogOpen(next: boolean) {
    if (!isControlled) {
      setInternalOpen(next)
    }
    onOpenChange?.(next)
  }

  function resetDraft() {
    setTitle("")
    setDescription("")
    setAssignedAgent("")
    setType("task")
    setStatus("to_do")
    setPriority("medium")
    setDueDate("")
    setLabels([])
    setLabelDraft("")
    setFormError(null)
    setFieldErrors({})
    setShowDiscardConfirm(false)
    setCreatedTask(null)
  }

  function openFresh() {
    setShowDiscardConfirm(false)
    setDialogOpen(true)
  }

  function handleDialogOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setShowDiscardConfirm(false)
      setDialogOpen(true)
      return
    }

    if (isPending) {
      return
    }

    if (isDirty && !showDiscardConfirm) {
      setShowDiscardConfirm(true)
      window.setTimeout(() => {
        keepEditingButtonRef.current?.focus()
      }, 0)
      return
    }

    setShowDiscardConfirm(false)
    setDialogOpen(false)
  }

  function handleAddLabel(rawValue?: string) {
    const candidate = (rawValue ?? labelDraft).trim()
    if (!candidate) return

    if (candidate.length > TASK_LABEL_MAX_LENGTH) {
      setFieldErrors((prev) => ({
        ...prev,
        labels: t.errors.validation.LABEL_TOO_LONG,
      }))
      return
    }

    const exists = labels.some(
      (item) => item.toLowerCase() === candidate.toLowerCase()
    )
    if (exists) {
      setLabelDraft("")
      setFieldErrors((prev) => {
        const next = { ...prev }
        delete next.labels
        return next
      })
      return
    }

    if (labels.length >= TASK_LABELS_MAX_COUNT) {
      setFieldErrors((prev) => ({
        ...prev,
        labels: t.errors.validation.LABELS_TOO_MANY,
      }))
      return
    }

    setLabels((prev) => [...prev, candidate])
    setLabelDraft("")
    setFieldErrors((prev) => {
      const next = { ...prev }
      delete next.labels
      return next
    })
  }

  function handleLabelKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault()
      handleAddLabel()
    }
  }

  function handleRemoveLabel(target: string) {
    setLabels((prev) => prev.filter((item) => item !== target))
    setFieldErrors((prev) => {
      const next = { ...prev }
      delete next.labels
      return next
    })
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (submitLockRef.current || isPending) return

    setFormError(null)
    setFieldErrors({})

    const finalLabels = [...labels]
    const trailingLabel = labelDraft.trim()
    if (trailingLabel) {
      const duplicate = finalLabels.some(
        (item) => item.toLowerCase() === trailingLabel.toLowerCase()
      )
      if (!duplicate) {
        finalLabels.push(trailingLabel)
      }
    }

    const rawPayload = {
      title,
      description,
      type,
      status,
      priority,
      dueDate: dueDate.trim() === "" ? null : dueDate.trim(),
      labels: finalLabels,
      assignedAgent: assignedAgent || null,
    }

    const clientCheck = validateWithSchema(CreateTaskInputSchema, rawPayload)
    if (!clientCheck.ok) {
      const mapped: Record<string, string> = {}
      for (const [k, code] of Object.entries(clientCheck.fieldErrors)) {
        mapped[k] = translateTaskValidationCode(code, locale)
      }
      setFieldErrors(mapped)
      setFormError(translateTaskValidationCode(clientCheck.message, locale))
      return
    }

    submitLockRef.current = true
    setIsPending(true)
    try {
      const result = await createTaskAction(clientCheck.data)
      if (!result.ok) {
        if (result.code === "VALIDATION" && result.fieldErrors) {
          const mapped: Record<string, string> = {}
          for (const [k, code] of Object.entries(result.fieldErrors)) {
            mapped[k] = translateTaskValidationCode(code, locale)
          }
          setFieldErrors(mapped)
        }
        setFormError(translateTaskErrorResult(result, locale))
        return
      }

      setCreatedTask(result.data)
      setLabels([])
      setLabelDraft("")
      onCreated?.(result.data)
      router.refresh()
    } catch {
      setFormError(t.errors.network)
    } finally {
      submitLockRef.current = false
      setIsPending(false)
    }
  }

  return (
    <>
      {trigger ? (
        <span onClick={openFresh} className="inline-flex">
          {trigger}
        </span>
      ) : (
        <Button
          type="button"
          variant="default"
          onClick={openFresh}
          className={cn("min-h-11 gap-2 px-4 md:min-h-9", triggerClassName)}
        >
          <Plus className="size-4" aria-hidden="true" />
          <span>{t.createButton}</span>
        </Button>
      )}

      <Dialog open={open} onOpenChange={handleDialogOpenChange}>
        <DialogContent
          initialFocus={titleInputRef}
          className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              if (isDirty) {
                event.preventDefault()
                event.stopPropagation()
                if (showDiscardConfirm) {
                  setShowDiscardConfirm(false)
                  window.setTimeout(() => {
                    titleInputRef.current?.focus()
                  }, 0)
                } else {
                  setShowDiscardConfirm(true)
                  window.setTimeout(() => {
                    keepEditingButtonRef.current?.focus()
                  }, 0)
                }
              }
            }
          }}
        >
          {createdTask ? (
            <div className="flex flex-col gap-4 py-2">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-primary">
                  <CheckCircle2
                    className="size-5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {t.createDialog.success.heading(createdTask.ticketKey)}
                  </span>
                </DialogTitle>
                <DialogDescription>
                  {t.createDialog.success.body(createdTask.title)}
                </DialogDescription>
              </DialogHeader>

              <div className="rounded-lg border border-border bg-muted/40 p-3 text-sm">
                <div className="font-mono text-xs font-semibold text-muted-foreground">
                  {createdTask.ticketKey}
                </div>
                <div className="mt-1 font-medium text-foreground">
                  {createdTask.title}
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    resetDraft()
                    window.setTimeout(() => {
                      titleInputRef.current?.focus()
                    }, 0)
                  }}
                  className="min-h-10 md:min-h-9"
                >
                  {t.createDialog.success.createAnother}
                </Button>
                <Button
                  type="button"
                  variant="default"
                  onClick={() => {
                    resetDraft()
                    setDialogOpen(false)
                  }}
                  className="min-h-10 md:min-h-9"
                >
                  {t.createDialog.success.close}
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>{t.createDialog.title}</DialogTitle>
                <DialogDescription>
                  {t.createDialog.description}
                </DialogDescription>
              </DialogHeader>

              {showDiscardConfirm ? (
                <div
                  role="alertdialog"
                  aria-label={t.createDialog.discardConfirm.message}
                  className="flex flex-col gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
                >
                  <p className="font-medium">
                    {t.createDialog.discardConfirm.message}
                  </p>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      ref={keepEditingButtonRef}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setShowDiscardConfirm(false)
                        window.setTimeout(() => {
                          titleInputRef.current?.focus()
                        }, 0)
                      }}
                      className="min-h-10 bg-background text-foreground md:min-h-8"
                    >
                      {t.createDialog.discardConfirm.keepEditing}
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        resetDraft()
                        setDialogOpen(false)
                      }}
                      className="min-h-10 md:min-h-8"
                    >
                      {t.createDialog.discardConfirm.discard}
                    </Button>
                  </div>
                </div>
              ) : null}

              {formError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
                >
                  <AlertCircle
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{formError}</span>
                </div>
              ) : null}

              <form
                onSubmit={handleSubmit}
                noValidate
                className="flex flex-col gap-4"
              >
                <FieldGroup className="gap-4">
                  {/* Title */}
                  <Field data-invalid={!!fieldErrors.title}>
                    <FieldLabel htmlFor="create-task-title">
                      <span>{t.createDialog.fields.titleLabel}</span>
                      <span className="text-destructive" aria-hidden="true">
                        {t.createDialog.fields.titleRequiredHint}
                      </span>
                    </FieldLabel>
                    <Input
                      ref={titleInputRef}
                      id="create-task-title"
                      name="title"
                      required
                      maxLength={TASK_TITLE_MAX_LENGTH}
                      value={title}
                      disabled={isPending}
                      placeholder={t.createDialog.fields.titlePlaceholder}
                      aria-invalid={!!fieldErrors.title}
                      aria-describedby={
                        fieldErrors.title
                          ? "create-task-title-error"
                          : undefined
                      }
                      onChange={(e) => {
                        setTitle(e.target.value)
                        setShowDiscardConfirm(false)
                        if (formError) {
                          setFormError(null)
                        }
                        if (fieldErrors.title) {
                          setFieldErrors((prev) => {
                            const next = { ...prev }
                            delete next.title
                            return next
                          })
                        }
                      }}
                      className="h-11 md:h-9"
                    />
                    <FieldError id="create-task-title-error">
                      {fieldErrors.title}
                    </FieldError>
                  </Field>

                  <TaskAgentField
                    locale={locale}
                    value={assignedAgent}
                    disabled={isPending}
                    onChange={setAssignedAgent}
                  />

                  {/* Description */}
                  <Field data-invalid={!!fieldErrors.description}>
                    <FieldLabel htmlFor="create-task-description">
                      {t.createDialog.fields.descriptionLabel}
                    </FieldLabel>
                    <textarea
                      id="create-task-description"
                      name="description"
                      rows={3}
                      maxLength={TASK_DESCRIPTION_MAX_LENGTH}
                      value={description}
                      disabled={isPending}
                      placeholder={t.createDialog.fields.descriptionPlaceholder}
                      aria-invalid={!!fieldErrors.description}
                      aria-describedby={
                        fieldErrors.description
                          ? "create-task-description-error"
                          : undefined
                      }
                      onChange={(e) => {
                        setDescription(e.target.value)
                        setShowDiscardConfirm(false)
                      }}
                      className="min-h-24 w-full rounded-lg border border-input bg-transparent px-3 py-2 text-base shadow-xs transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive md:text-sm dark:bg-input/30"
                    />
                    <FieldError id="create-task-description-error">
                      {fieldErrors.description}
                    </FieldError>
                  </Field>

                  {/* Type / Priority / Status */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Field>
                      <FieldLabel htmlFor="create-task-type">
                        {t.createDialog.fields.typeLabel}
                      </FieldLabel>
                      <select
                        id="create-task-type"
                        name="type"
                        value={type}
                        disabled={isPending}
                        onChange={(e) => {
                          setType(e.target.value as TaskType)
                          setShowDiscardConfirm(false)
                        }}
                        className="h-11 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9"
                      >
                        {TASK_TYPES.map((val) => (
                          <option key={val} value={val}>
                            {t.types[val]}
                          </option>
                        ))}
                      </select>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="create-task-priority">
                        {t.createDialog.fields.priorityLabel}
                      </FieldLabel>
                      <select
                        id="create-task-priority"
                        name="priority"
                        value={priority}
                        disabled={isPending}
                        onChange={(e) => {
                          setPriority(e.target.value as TaskPriority)
                          setShowDiscardConfirm(false)
                        }}
                        className="h-11 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9"
                      >
                        {TASK_PRIORITIES.map((val) => (
                          <option key={val} value={val}>
                            {t.priorities[val]}
                          </option>
                        ))}
                      </select>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="create-task-status">
                        {t.createDialog.fields.statusLabel}
                      </FieldLabel>
                      <select
                        id="create-task-status"
                        name="status"
                        value={status}
                        disabled={isPending}
                        onChange={(e) => {
                          setStatus(e.target.value as TaskStatus)
                          setShowDiscardConfirm(false)
                        }}
                        className="h-11 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:h-9"
                      >
                        {TASK_STATUSES.map((val) => (
                          <option key={val} value={val}>
                            {t.statuses[val]}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>

                  {/* Due Date */}
                  <Field data-invalid={!!fieldErrors.dueDate}>
                    <FieldLabel htmlFor="create-task-due-date">
                      {t.createDialog.fields.dueDateLabel}
                    </FieldLabel>
                    <div className="flex items-center gap-2">
                      <Input
                        id="create-task-due-date"
                        name="dueDate"
                        type="date"
                        value={dueDate}
                        disabled={isPending}
                        aria-invalid={!!fieldErrors.dueDate}
                        aria-describedby={
                          fieldErrors.dueDate
                            ? "create-task-due-date-error"
                            : undefined
                        }
                        onChange={(e) => {
                          setDueDate(e.target.value)
                          setShowDiscardConfirm(false)
                        }}
                        className="h-11 flex-1 md:h-9"
                      />
                      {dueDate ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isPending}
                          onClick={() => setDueDate("")}
                          className="min-h-11 px-3 md:min-h-9"
                        >
                          {t.createDialog.fields.dueDateClear}
                        </Button>
                      ) : null}
                    </div>
                    <FieldError id="create-task-due-date-error">
                      {fieldErrors.dueDate}
                    </FieldError>
                  </Field>

                  {/* Labels */}
                  <Field data-invalid={!!fieldErrors.labels}>
                    <FieldLabel htmlFor="create-task-labels">
                      {t.createDialog.fields.labelsLabel}
                    </FieldLabel>
                    <div className="flex items-center gap-2">
                      <Input
                        id="create-task-labels"
                        name="labelDraft"
                        list="create-task-label-suggestions"
                        maxLength={TASK_LABEL_MAX_LENGTH}
                        value={labelDraft}
                        disabled={isPending}
                        placeholder={t.createDialog.fields.labelsPlaceholder}
                        aria-invalid={!!fieldErrors.labels}
                        aria-describedby={
                          fieldErrors.labels
                            ? "create-task-labels-error"
                            : "create-task-labels-hint"
                        }
                        onChange={(e) => {
                          setLabelDraft(e.target.value)
                          setShowDiscardConfirm(false)
                        }}
                        onKeyDown={handleLabelKeyDown}
                        className="h-11 flex-1 md:h-9"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isPending || !labelDraft.trim()}
                        onClick={() => handleAddLabel()}
                        className="min-h-11 px-3 md:min-h-9"
                      >
                        {t.createDialog.fields.labelsAddButton}
                      </Button>
                    </div>
                    {availableLabels.length > 0 ? (
                      <datalist id="create-task-label-suggestions">
                        {availableLabels.map((item) => (
                          <option key={item} value={item} />
                        ))}
                      </datalist>
                    ) : null}

                    {labels.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {labels.map((item) => (
                          <span
                            key={item}
                            className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary py-0.5 pr-1 pl-2.5 text-xs font-medium text-secondary-foreground"
                          >
                            <span>{item}</span>
                            <button
                              type="button"
                              aria-label={t.createDialog.fields.removeLabel(
                                item
                              )}
                              disabled={isPending}
                              onClick={() => handleRemoveLabel(item)}
                              className="inline-flex size-5 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              <X className="size-3" aria-hidden="true" />
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : null}

                    <FieldDescription id="create-task-labels-hint">
                      {t.createDialog.fields.labelsHint(
                        TASK_LABELS_MAX_COUNT,
                        TASK_LABEL_MAX_LENGTH
                      )}
                    </FieldDescription>
                    <FieldError id="create-task-labels-error">
                      {fieldErrors.labels}
                    </FieldError>
                  </Field>
                </FieldGroup>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => handleDialogOpenChange(false)}
                    className="min-h-11 md:min-h-9"
                  >
                    {t.createDialog.cancel}
                  </Button>
                  <Button
                    type="submit"
                    variant="default"
                    disabled={isPending}
                    className="min-h-11 gap-2 md:min-h-9"
                  >
                    {isPending ? (
                      <LoaderCircle
                        className="size-4 animate-spin"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span>
                      {isPending
                        ? t.createDialog.submitting
                        : t.createDialog.submit}
                    </span>
                  </Button>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
