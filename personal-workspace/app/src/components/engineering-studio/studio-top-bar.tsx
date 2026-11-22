"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronRight } from "lucide-react"

import { dictionaries, type Locale } from "@/lib/i18n"
import type { TabId } from "@/modules/engineering-studio/catalog"

export interface StudioTopBarProps {
  levelTitle: string
  groupTitle: string
  lessonTitle: string
  lessonId: string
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
    <header className="border-b border-border bg-card px-4 py-2.5">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        {/* Left: Breadcrumbs & Title */}
        <div className="space-y-1">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs text-muted-foreground"
          >
            <span className="truncate">{levelTitle}</span>
            <ChevronRight className="h-3 w-3 shrink-0" />
            <span className="truncate">{groupTitle}</span>
            <ChevronRight className="h-3 w-3 shrink-0" />
            <span className="font-medium text-foreground">Bài {lessonId}</span>
          </nav>
          <h1 className="text-sm font-semibold text-foreground md:text-base">
            Bài {lessonId} · {lessonTitle}
          </h1>
        </div>

        {/* Right: Progress bar info if provided */}
        {progressPercent > 0 && (
          <div className="hidden items-center gap-2 lg:flex">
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
      </div>

      {/* Tabs Row */}
      {availableTabs.length > 0 && (
        <div className="mt-3 flex items-center gap-1 overflow-x-auto border-t border-border/60 pt-2">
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
