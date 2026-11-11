"use client"

import { useState, useTransition, type FormEvent } from "react"
import { AlertCircle, Check, Loader2, Pencil, Plus, Trash2, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  addChecklistItemAction,
  deleteChecklistItemAction,
  toggleChecklistItemAction,
  updateChecklistItemAction,
} from "@/modules/tasks/actions"
import {
  getTasksMessages,
  translateTaskErrorResult,
} from "@/modules/tasks/messages"
import {
  TASK_CHECKLIST_MAX_ITEMS,
  TASK_CHECKLIST_TITLE_MAX_LENGTH,
  type TaskChecklistItemDTO,
} from "@/modules/tasks/types"

export type TaskChecklistProps = {
  locale: Locale
  taskId: string
  version: number
  archived: boolean
  isDraftDirty: boolean
  checklist: TaskChecklistItemDTO[]
  onChecklistMutated: (
    updatedChecklist: TaskChecklistItemDTO[],
    newVersion: number
  ) => void
  onError: (message: string) => void
  onConflict: () => void
}

export function TaskChecklist({
  locale,
  taskId,
  version,
  archived,
  isDraftDirty,
  checklist,
  onChecklistMutated,
  onError,
  onConflict,
}: TaskChecklistProps) {
  const t = getTasksMessages(locale)
  const [newTitle, setNewTitle] = useState("")
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingTitle, setEditingTitle] = useState("")
  const [isPending, startTransition] = useTransition()
  const [pendingItemId, setPendingItemId] = useState<string | null>(null)

  const total = checklist.length
  const done = checklist.filter((item) => item.completed).length
  const progressPercent = total > 0 ? Math.round((done / total) * 100) : 0
  const isMaxReached = total >= TASK_CHECKLIST_MAX_ITEMS
  const isDisabled = archived || isDraftDirty || isPending

  function handleToggle(item: TaskChecklistItemDTO) {
    if (isDisabled) return

    setPendingItemId(item.id)
    startTransition(async () => {
      try {
        const nextCompleted = !item.completed
        const res = await toggleChecklistItemAction(taskId, item.id, {
          completed: nextCompleted,
          expectedVersion: version,
        })

        if (!res.ok) {
          if (res.code === "CONFLICT") {
            onConflict()
          } else {
            onError(translateTaskErrorResult(res, locale))
          }
          return
        }

        const nextList = checklist.map((i) =>
          i.id === item.id ? res.data.item : i
        )
        onChecklistMutated(nextList, res.data.version)
      } catch {
        onError(t.errors.network)
      } finally {
        setPendingItemId(null)
      }
    })
  }

  function handleStartEdit(item: TaskChecklistItemDTO) {
    if (isDisabled) return
    setEditingId(item.id)
    setEditingTitle(item.title)
  }

  function handleCancelEdit() {
    setEditingId(null)
    setEditingTitle("")
  }

  function handleSaveEdit(item: TaskChecklistItemDTO) {
    const trimmed = editingTitle.trim()
    if (!trimmed || trimmed === item.title) {
      handleCancelEdit()
      return
    }

    setPendingItemId(item.id)
    startTransition(async () => {
      try {
        const res = await updateChecklistItemAction(taskId, item.id, {
          title: trimmed,
          expectedVersion: version,
        })

        if (!res.ok) {
          if (res.code === "CONFLICT") {
            onConflict()
          } else {
            onError(translateTaskErrorResult(res, locale))
          }
          return
        }

        const nextList = checklist.map((i) =>
          i.id === item.id ? res.data.item : i
        )
        onChecklistMutated(nextList, res.data.version)
        handleCancelEdit()
      } catch {
        onError(t.errors.network)
      } finally {
        setPendingItemId(null)
      }
    })
  }

  function handleDelete(item: TaskChecklistItemDTO) {
    if (isDisabled) return

    setPendingItemId(item.id)
    startTransition(async () => {
      try {
        const res = await deleteChecklistItemAction(taskId, item.id, {
          expectedVersion: version,
        })

        if (!res.ok) {
          if (res.code === "CONFLICT") {
            onConflict()
          } else {
            onError(translateTaskErrorResult(res, locale))
          }
          return
        }

        const nextList = checklist.filter((i) => i.id !== item.id)
        onChecklistMutated(nextList, res.data.version)
        if (editingId === item.id) {
          handleCancelEdit()
        }
      } catch {
        onError(t.errors.network)
      } finally {
        setPendingItemId(null)
      }
    })
  }

  function handleAddItem(e: FormEvent) {
    e.preventDefault()
    if (isDisabled || isMaxReached) return

    const trimmed = newTitle.trim()
    if (!trimmed) return

    startTransition(async () => {
      try {
        const res = await addChecklistItemAction(taskId, {
          title: trimmed,
          expectedVersion: version,
        })

        if (!res.ok) {
          if (res.code === "CONFLICT") {
            onConflict()
          } else {
            onError(translateTaskErrorResult(res, locale))
          }
          return
        }

        const nextList = [...checklist, res.data.item]
        onChecklistMutated(nextList, res.data.version)
        setNewTitle("")
      } catch {
        onError(t.errors.network)
      }
    })
  }

  return (
    <section
      aria-labelledby="checklist-heading"
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2
            id="checklist-heading"
            className="text-base font-semibold text-foreground"
          >
            {t.checklist.title}
          </h2>
          {total > 0 ? (
            <span className="text-xs font-medium text-muted-foreground tabular-nums">
              {t.checklist.progress(done, total)}
            </span>
          ) : null}
        </div>

        {total > 0 ? (
          <div className="flex items-center gap-2">
            <div
              role="progressbar"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={t.checklist.progress(done, total)}
              className="h-2 w-24 overflow-hidden rounded-full bg-secondary sm:w-32"
            >
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <span className="text-xs font-semibold text-muted-foreground tabular-nums">
              {progressPercent}%
            </span>
          </div>
        ) : null}
      </div>

      {/* Dirty draft warning hint */}
      {isDraftDirty && !archived ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground"
        >
          <AlertCircle className="size-4 shrink-0 text-muted-foreground" />
          <span>{t.detail.dirtyLockedHint}</span>
        </div>
      ) : null}

      {/* Checklist items list */}
      {checklist.length === 0 ? (
        <p className="py-2 text-xs text-muted-foreground">
          {t.checklist.empty}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border/60">
          {checklist.map((item) => {
            const isItemPending = isPending && pendingItemId === item.id
            const isEditing = editingId === item.id

            return (
              <li
                key={item.id}
                className={cn(
                  "group flex min-h-11 items-center justify-between gap-3 py-2 text-sm transition-colors",
                  isItemPending ? "opacity-60" : ""
                )}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <input
                    type="checkbox"
                    checked={item.completed}
                    disabled={isDisabled || isItemPending}
                    onChange={() => handleToggle(item)}
                    className="size-4.5 shrink-0 rounded border-input accent-primary outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={item.title}
                  />

                  {isEditing ? (
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <Input
                        type="text"
                        value={editingTitle}
                        maxLength={TASK_CHECKLIST_TITLE_MAX_LENGTH}
                        disabled={isItemPending}
                        autoFocus
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault()
                            handleSaveEdit(item)
                          } else if (e.key === "Escape") {
                            e.preventDefault()
                            handleCancelEdit()
                          }
                        }}
                        className="h-8 flex-1 text-sm"
                      />
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="default"
                        disabled={isItemPending || !editingTitle.trim()}
                        onClick={() => handleSaveEdit(item)}
                        aria-label={t.checklist.saveItem}
                      >
                        <Check className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        disabled={isItemPending}
                        onClick={handleCancelEdit}
                        aria-label={t.checklist.cancelEdit}
                      >
                        <X className="size-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <span
                      onDoubleClick={() => handleStartEdit(item)}
                      className={cn(
                        "cursor-pointer break-words transition-colors",
                        item.completed
                          ? "text-muted-foreground line-through"
                          : "text-foreground"
                      )}
                    >
                      {item.title}
                    </span>
                  )}
                </div>

                {!isEditing && !archived ? (
                  <div className="flex items-center gap-1 opacity-90 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={isDisabled || isItemPending}
                      onClick={() => handleStartEdit(item)}
                      aria-label={t.checklist.editItemTitle}
                      className="size-7 text-muted-foreground hover:text-foreground"
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={isDisabled || isItemPending}
                      onClick={() => handleDelete(item)}
                      aria-label={t.checklist.deleteItemAria(item.title)}
                      className="size-7 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}

      {/* Add new checklist item form */}
      {!archived && (
        <form onSubmit={handleAddItem} className="mt-1 flex items-center gap-2">
          <Input
            type="text"
            value={newTitle}
            maxLength={TASK_CHECKLIST_TITLE_MAX_LENGTH}
            disabled={isDisabled || isMaxReached}
            placeholder={
              isMaxReached
                ? t.checklist.maxReached
                : t.checklist.addItemPlaceholder
            }
            onChange={(e) => setNewTitle(e.target.value)}
            className="h-9 flex-1 text-sm bg-background"
          />
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            disabled={isDisabled || isMaxReached || !newTitle.trim()}
            className="h-9 gap-1.5 px-3 text-xs font-medium"
          >
            {isPending && pendingItemId === null ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Plus className="size-3.5" />
            )}
            <span>{t.checklist.addItemButton}</span>
          </Button>
        </form>
      )}
    </section>
  )
}
