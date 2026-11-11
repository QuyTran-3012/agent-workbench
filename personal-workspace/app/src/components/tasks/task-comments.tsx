"use client"

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
} from "react"
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import type { Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  addTaskCommentAction,
  listTaskCommentsAction,
} from "@/modules/tasks/actions"
import { formatDateTimeInVietnam } from "@/modules/tasks/date"
import {
  getTasksMessages,
  translateTaskErrorResult,
} from "@/modules/tasks/messages"
import {
  TASK_COMMENT_MAX_LENGTH,
  type TaskCommentDTO,
  type TaskCommentPageDTO,
} from "@/modules/tasks/types"

export type TaskCommentsProps = {
  locale: Locale
  taskId: string
  version: number
  archived: boolean
  isDraftDirty: boolean
  initialComments: TaskCommentDTO[]
  initialPagination: Omit<TaskCommentPageDTO, "items">
  onCommentAdded: (newComment: TaskCommentDTO, newVersion: number) => void
  onError: (message: string) => void
  onConflict: () => void
}

function renderSafeTextWithLinks(text: string) {
  if (!text) return null
  const urlRegex = /(https?:\/\/[^\s<]+)/g
  const parts = text.split(urlRegex)

  return parts.map((part, index) => {
    if (part.match(urlRegex)) {
      return (
        <a
          key={index}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline underline-offset-2 hover:text-primary/80 break-all"
        >
          {part}
        </a>
      )
    }
    return part
  })
}

export function TaskComments({
  locale,
  taskId,
  version,
  archived,
  isDraftDirty,
  initialComments,
  initialPagination,
  onCommentAdded,
  onError,
  onConflict,
}: TaskCommentsProps) {
  const t = getTasksMessages(locale)
  const [commentText, setCommentText] = useState("")
  const [comments, setComments] = useState<TaskCommentDTO[]>(initialComments)
  const [pagination, setPagination] =
    useState<Omit<TaskCommentPageDTO, "items">>(initialPagination)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isPagePending, startPageTransition] = useTransition()
  const [loadError, setLoadError] = useState<string | null>(null)
  const [failedPage, setFailedPage] = useState<number | null>(null)

  // Track latest request ID to prevent slow out-of-order pagination/reload responses from overwriting new data
  const requestIdRef = useRef(0)

  // Synchronize when parent passes fresh comments or pagination (e.g. reload latest, save, refresh)
  // Stores previous props to adjust state during render (React recommended pattern)
  // Preserves unsaved commentText draft in textarea
  const [prevInitialComments, setPrevInitialComments] = useState(initialComments)
  const [prevInitialPagination, setPrevInitialPagination] = useState(initialPagination)

  if (initialComments !== prevInitialComments) {
    setPrevInitialComments(initialComments)
    setComments(initialComments)
    setLoadError(null)
    setFailedPage(null)
  }

  if (initialPagination !== prevInitialPagination) {
    setPrevInitialPagination(initialPagination)
    setPagination(initialPagination)
  }

  // Invalidate any in-flight pagination requests when parent passes fresh snapshot props
  useEffect(() => {
    requestIdRef.current += 1
  }, [initialComments, initialPagination])

  const isDisabled = archived || isDraftDirty || isSubmitting
  const total = pagination.total

  async function fetchCommentsPage(targetPage: number, pageSize: number) {
    const reqId = ++requestIdRef.current
    try {
      const res = await listTaskCommentsAction(taskId, {
        page: targetPage,
        pageSize,
      })
      if (reqId !== requestIdRef.current) return

      if (!res.ok) {
        const errMsg = translateTaskErrorResult(res, locale)
        setLoadError(errMsg)
        setFailedPage(targetPage)
        onError(errMsg)
        return
      }

      setComments(res.data.items)
      setPagination({
        page: res.data.page,
        pageSize: res.data.pageSize,
        total: res.data.total,
        totalPages: res.data.totalPages,
      })
      setLoadError(null)
      setFailedPage(null)
    } catch {
      if (reqId !== requestIdRef.current) return
      const errMsg = t.comments.loadError || t.errors.network
      setLoadError(errMsg)
      setFailedPage(targetPage)
      onError(t.errors.network)
    }
  }

  function handlePageChange(targetPage: number) {
    if (
      targetPage < 1 ||
      targetPage > pagination.totalPages ||
      isPagePending ||
      isSubmitting
    ) {
      return
    }

    startPageTransition(async () => {
      await fetchCommentsPage(targetPage, pagination.pageSize)
    })
  }

  async function handleSendComment(e: FormEvent) {
    e.preventDefault()
    const trimmed = commentText.trim()
    if (!trimmed || isDisabled) return

    setIsSubmitting(true)
    setLoadError(null)
    setFailedPage(null)

    try {
      const res = await addTaskCommentAction(taskId, {
        body: trimmed,
        expectedVersion: version,
      })

      if (!res.ok) {
        if (res.code === "CONFLICT") {
          onConflict()
        } else {
          onError(translateTaskErrorResult(res, locale))
        }
        // KEEP comment draft on failure!
        return
      }

      // Success: ONLY clear textarea draft when submission succeeds
      setCommentText("")
      onCommentAdded(res.data.comment, res.data.version)

      // Reload appropriate page from server (new comments are appended in createdAt ASC order on the last page)
      const newTotal = pagination.total + 1
      const targetPage = Math.max(1, Math.ceil(newTotal / pagination.pageSize))

      startPageTransition(async () => {
        await fetchCommentsPage(targetPage, pagination.pageSize)
      })
    } catch {
      // KEEP comment draft on network error!
      onError(t.errors.network)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section
      aria-labelledby="comments-heading"
      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="size-4.5 text-muted-foreground" aria-hidden="true" />
          <h2
            id="comments-heading"
            className="text-base font-semibold text-foreground"
          >
            {t.comments.title}
          </h2>
          <span className="text-xs font-semibold text-muted-foreground tabular-nums">
            {t.comments.count(total)}
          </span>
        </div>

        {/* Pagination summary / controls */}
        {pagination.totalPages > 1 ? (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="tabular-nums">
              {t.comments.pagination(
                pagination.page,
                pagination.totalPages,
                pagination.total
              )}
            </span>
            <div className="flex items-center gap-0.5 ml-1">
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                disabled={pagination.page <= 1 || isPagePending || isSubmitting}
                onClick={() => handlePageChange(pagination.page - 1)}
                aria-label={t.comments.prevPage}
                className="size-7 bg-background"
              >
                <ChevronLeft className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                disabled={
                  pagination.page >= pagination.totalPages ||
                  isPagePending ||
                  isSubmitting
                }
                onClick={() => handlePageChange(pagination.page + 1)}
                aria-label={t.comments.nextPage}
                className="size-7 bg-background"
              >
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        ) : null}
      </div>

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

      {/* New comment input form */}
      {!archived && (
        <form onSubmit={handleSendComment} className="flex flex-col gap-2">
          <div className="relative">
            <textarea
              value={commentText}
              maxLength={TASK_COMMENT_MAX_LENGTH}
              disabled={isDisabled}
              placeholder={t.comments.inputPlaceholder}
              rows={3}
              onChange={(e) => setCommentText(e.target.value)}
              className="w-full resize-y rounded-lg border border-input bg-background p-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {commentText.length} / {TASK_COMMENT_MAX_LENGTH}
            </span>
            <Button
              type="submit"
              variant="default"
              size="sm"
              disabled={isDisabled || !commentText.trim()}
              className="h-8 gap-1.5 px-3 text-xs font-medium"
            >
              {isSubmitting ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Send className="size-3.5" />
              )}
              <span>
                {isSubmitting
                  ? t.comments.submitting
                  : t.comments.submitButton}
              </span>
            </Button>
          </div>
        </form>
      )}

      {/* Comment list */}
      {comments.length === 0 ? (
        <p className="py-3 text-xs text-muted-foreground">
          {t.comments.empty}
        </p>
      ) : (
        <div
          className={cn(
            "flex flex-col gap-3 transition-opacity",
            isPagePending ? "opacity-50" : ""
          )}
        >
          {comments.map((comment) => (
            <article
              key={comment.id}
              className="flex flex-col gap-1.5 rounded-lg border border-border/80 bg-background/50 p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                <span className="font-semibold text-foreground">
                  {comment.authorName}
                </span>
                <time
                  dateTime={comment.createdAt}
                  className="text-muted-foreground tabular-nums"
                >
                  {formatDateTimeInVietnam(comment.createdAt, locale)}
                </time>
              </div>
              <div className="whitespace-pre-wrap break-words text-sm text-foreground/90 leading-relaxed">
                {renderSafeTextWithLinks(comment.body)}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
