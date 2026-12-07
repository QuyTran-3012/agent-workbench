"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronRight, Clock } from "lucide-react"

import { BookmarkButton } from "@/components/engineering-studio/bookmark-button"
import { dictionaries, type Locale } from "@/lib/i18n"
import type { TabId } from "@/modules/engineering-studio/catalog"

export interface StudioTopBarProps {
  levelTitle: string
  groupTitle: string
  lessonTitle: string
  lessonId: string
  summary?: string
  estimateMinutes?: number
  hasLab?: boolean
  isBookmarked?: boolean
  activeTab?: TabId
  availableTabs?: TabId[]
  progressPercent?: number
  locale?: Locale
}

export function StudioTopBar({
  levelTitle,
  groupTitle,
  lessonTitle,
  lessonId,
  summary,
  estimateMinutes,
  hasLab = false,
  isBookmarked = false,
  activeTab = "content",
  availableTabs = ["content", "code", "practice", "quiz", "references"],
  progressPercent = 0,
  locale = "vi",
}: StudioTopBarProps) {
  const pathname = usePathname()
  const t = dictionaries[locale].engineeringStudio

  const tabLabels: Record<TabId, string> = {
    content: t.tabContent,
    code: t.tabCode,
    practice: t.tabPractice,
    quiz: t.tabQuiz,
    references: t.tabReferences,
  }

  return (
    <header className="border-b border-border bg-card px-4 py-3 space-y-2 shrink-0">
      {/* 1. Breadcrumb: Level › Group › <lesson title> (no hardcoded 'Bài') */}
      <nav
        aria-label="Breadcrumb"
        className="flex items-center gap-1.5 text-xs text-muted-foreground"
      >
        <span className="truncate">{levelTitle}</span>
        <ChevronRight className="h-3 w-3 shrink-0" />
        <span className="truncate">{groupTitle}</span>
        <ChevronRight className="h-3 w-3 shrink-0" />
        <span className="truncate font-medium text-foreground">{lessonTitle}</span>
      </nav>

      {/* 2. Row with Bookmark button and h1 */}
      <div className="flex items-center gap-2">
        <BookmarkButton
          lessonId={lessonId}
          initialBookmarked={isBookmarked}
          locale={locale}
        />
        <h1 className="text-base font-bold tracking-tight text-foreground md:text-lg">
          {t.lessonLabel} {lessonId} · {lessonTitle}
        </h1>
      </div>

      {/* 3. One-line description (summary) */}
      {summary && (
        <p className="text-xs text-muted-foreground line-clamp-2 md:text-sm">
          {summary}
        </p>
      )}

      {/* 4. Badges: Level title, ~N phút, and 'Lab có sẵn' */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {levelTitle && (
          <span className="rounded bg-muted px-2 py-0.5 font-medium text-foreground">
            {levelTitle}
          </span>
        )}
        {estimateMinutes !== undefined && estimateMinutes > 0 && (
          <span className="flex items-center gap-1 rounded bg-muted/60 px-2 py-0.5 text-muted-foreground">
            <Clock className="h-3 w-3" />
            <span>
              ~{estimateMinutes} {t.minuteRead}
            </span>
          </span>
        )}
        {hasLab && (
          <span className="rounded bg-primary/10 px-2 py-0.5 font-medium text-primary">
            {t.labAvailable}
          </span>
        )}
      </div>

      {/* 5. Progress bar and lesson sub-tabs */}
      {progressPercent > 0 && (
        <div className="flex items-center gap-2 pt-1">
          <span className="text-xs text-muted-foreground">{t.progress}</span>
          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            {progressPercent}%
          </span>
        </div>
      )}

      {/* Tabs Row */}
      {availableTabs.length > 0 && (
        <div className="mt-2 flex items-center gap-1 overflow-x-auto border-t border-border/60 pt-2">
          {availableTabs.map((tab) => {
            const isActive = activeTab === tab
            const href = `${pathname}?tab=${tab}`

            return (
              <Link
                key={tab}
                href={href}
                className={`whitespace-nowrap px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  isActive
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                }`}
              >
                {tabLabels[tab]}
              </Link>
            )
          })}
        </div>
      )}
    </header>
  )
}
