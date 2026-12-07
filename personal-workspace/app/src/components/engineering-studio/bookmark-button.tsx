"use client"

import { useState, useTransition } from "react"
import { Bookmark } from "lucide-react"

import { toggleBookmarkAction } from "@/app/(app)/engineering-studio/actions"
import { Button } from "@/components/ui/button"
import { dictionaries, type Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"

export interface BookmarkButtonProps {
  lessonId: string
  initialBookmarked?: boolean
  locale?: Locale
  className?: string
}

export function BookmarkButton({
  lessonId,
  initialBookmarked = false,
  locale = "vi",
  className,
}: BookmarkButtonProps) {
  const t = dictionaries[locale].engineeringStudio
  const [isPending, startTransition] = useTransition()
  const [optimisticBookmarked, setOptimisticBookmarked] = useState(initialBookmarked)
  const [prevLessonId, setPrevLessonId] = useState(lessonId)

  if (prevLessonId !== lessonId) {
    setPrevLessonId(lessonId)
    setOptimisticBookmarked(initialBookmarked)
  }

  const handleToggle = () => {
    const nextVal = !optimisticBookmarked
    setOptimisticBookmarked(nextVal)

    startTransition(async () => {
      const res = await toggleBookmarkAction(lessonId)
      if (!res.success) {
        setOptimisticBookmarked(!nextVal)
      } else {
        setOptimisticBookmarked(res.data)
      }
    })
  }

  const label = optimisticBookmarked ? t.bookmarked : t.bookmark

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      aria-pressed={optimisticBookmarked}
      title={label}
      disabled={isPending}
      onClick={handleToggle}
      className={cn(
        "h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground",
        className
      )}
    >
      <Bookmark
        className={cn(
          "h-4 w-4 transition-colors",
          optimisticBookmarked && "fill-primary text-primary"
        )}
      />
    </Button>
  )
}
