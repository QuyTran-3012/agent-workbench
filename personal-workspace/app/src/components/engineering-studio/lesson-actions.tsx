"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from "lucide-react"

import {
  setLessonStatusAction,
  toggleBookmarkAction,
} from "@/app/(app)/engineering-studio/actions"
import { Button } from "@/components/ui/button"
import { dictionaries, type Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { LessonProgressStatus } from "@/modules/engineering-studio/progress"

export interface NeighborLesson {
  id: string
  title: string
}

export interface LessonActionsProps {
  lessonId: string
  initialBookmarked: boolean
  initialStatus: LessonProgressStatus
  prevLesson?: NeighborLesson
  nextLesson?: NeighborLesson
  locale?: Locale
}

export function LessonActions({
  lessonId,
  initialBookmarked,
  initialStatus,
  prevLesson,
  nextLesson,
  locale = "vi",
}: LessonActionsProps) {
  const t = dictionaries[locale].engineeringStudio

  const [isPending, startTransition] = useTransition()
  const [optimisticBookmarked, setOptimisticBookmarked] = useState(initialBookmarked)
  const [optimisticStatus, setOptimisticStatus] =
    useState<LessonProgressStatus>(initialStatus)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const isCompleted = optimisticStatus === "completed"

  const handleToggleBookmark = () => {
    setErrorMessage(null)
    const nextVal = !optimisticBookmarked
    setOptimisticBookmarked(nextVal)

    startTransition(async () => {
      const result = await toggleBookmarkAction(lessonId)
      if (!result.success) {
        setOptimisticBookmarked(!nextVal)
        setErrorMessage(result.error || t.actionError)
      } else {
        setOptimisticBookmarked(result.data)
      }
    })
  }

  const handleToggleStatus = () => {
    setErrorMessage(null)
    const nextStatus: LessonProgressStatus = isCompleted ? "learning" : "completed"

    setOptimisticStatus(nextStatus)

    startTransition(async () => {
      const result = await setLessonStatusAction(lessonId, nextStatus)
      if (!result.success) {
        setOptimisticStatus(optimisticStatus)
        setErrorMessage(result.error || t.actionError)
      }
    })
  }

  return (
    <footer className="mt-8 space-y-4 border-t border-border pt-6">
      {errorMessage && (
        <div className="flex items-center gap-2 rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Main Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Bookmark button */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleToggleBookmark}
          disabled={isPending}
          className={cn(
            "gap-1.5 transition-colors",
            optimisticBookmarked && "border-amber-500/40 text-amber-500 hover:text-amber-600 dark:text-amber-400"
          )}
        >
          <Bookmark
            className={cn(
              "h-4 w-4 transition-transform",
              optimisticBookmarked && "fill-current"
            )}
          />
          <span>{optimisticBookmarked ? t.bookmarked : t.bookmark}</span>
        </Button>

        {/* Status toggle button */}
        <Button
          type="button"
          size="sm"
          onClick={handleToggleStatus}
          disabled={isPending}
          className={cn(
            "gap-1.5 font-medium transition-all",
            isCompleted
              ? "border border-border bg-muted/60 text-foreground hover:bg-muted"
              : "bg-[#22C55E] text-white hover:bg-[#16a34a] shadow-xs"
          )}
        >
          {isCompleted ? (
            <>
              <RotateCcw className="h-4 w-4" />
              <span>{t.restartLesson}</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="h-4 w-4" />
              <span>{t.markCompleted}</span>
            </>
          )}
        </Button>
      </div>

      {/* Navigation Links: Prev & Next */}
      <div className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-2">
        {prevLesson ? (
          <Link
            href={`/engineering-studio/lessons/${prevLesson.id}`}
            className="flex items-center gap-2 rounded-lg border border-border bg-card p-3 text-left transition-colors hover:border-primary/50 hover:bg-accent/40"
          >
            <ChevronLeft className="h-4 w-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <span className="block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                {t.prevLesson}
              </span>
              <span className="block truncate text-xs font-semibold text-foreground">
                {t.lessonLabel} {prevLesson.id} · {prevLesson.title}
              </span>
            </div>
          </Link>
        ) : (
          <div />
        )}

        {nextLesson ? (
          <Link
            href={`/engineering-studio/lessons/${nextLesson.id}`}
            className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card p-3 text-right transition-colors hover:border-primary/50 hover:bg-accent/40 sm:justify-end"
          >
            <div className="min-w-0 text-right">
              <span className="block text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                {t.nextLesson}
              </span>
              <span className="block truncate text-xs font-semibold text-foreground">
                {t.lessonLabel} {nextLesson.id} · {nextLesson.title}
              </span>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </Link>
        ) : (
          <div />
        )}
      </div>
    </footer>
  )
}
