"use client"

import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"

import { dictionaries, type Locale } from "@/lib/i18n"
import {
  getActiveCourseTab,
  getCourseNavTabs,
  type CourseNavTabId,
} from "./course-nav"

export interface CourseTopBarProps {
  courseTitle: string
  firstLabLessonId?: string | null
  completedCount: number
  totalLessons: number
  progressPercent: number
  locale?: Locale
}

export function CourseTopBar({
  courseTitle,
  firstLabLessonId,
  completedCount,
  totalLessons,
  progressPercent,
  locale = "vi",
}: CourseTopBarProps) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const t = dictionaries[locale].engineeringStudio

  const activeTab = getActiveCourseTab(pathname, searchParams?.toString())
  const tabs = getCourseNavTabs({ firstLabLessonId })

  const tabLabels: Record<CourseNavTabId, string> = {
    learn: t.tabLearn,
    lab: t.tabLab,
    capstone: t.tabCapstone,
    quiz: t.tabQuiz,
    resources: t.tabResources,
  }

  return (
    <header className="border-b border-border bg-card px-4 py-2.5 shrink-0">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        {/* Left: Course Title & Subtitle + Navigation Tabs */}
        <div className="space-y-2">
          <div>
            <h1 className="text-sm font-bold tracking-tight text-foreground md:text-base">
              {courseTitle}
            </h1>
            <p className="text-xs text-muted-foreground line-clamp-1">
              {t.courseSubtitle}
            </p>
          </div>

          <nav
            aria-label="Course navigation"
            className="flex items-center gap-1 overflow-x-auto"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id
              const label = tabLabels[tab.id]

              if (tab.disabled) {
                return (
                  <span
                    key={tab.id}
                    className="flex items-center gap-1.5 whitespace-nowrap px-3 py-1 text-xs font-medium text-muted-foreground/60 cursor-not-allowed select-none"
                  >
                    <span>{label}</span>
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground font-normal">
                      {t.comingSoon}
                    </span>
                  </span>
                )
              }

              return (
                <Link
                  key={tab.id}
                  href={tab.href || "#"}
                  className={`whitespace-nowrap px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                    isActive
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  }`}
                >
                  {label}
                </Link>
              )
            })}
          </nav>
        </div>

        {/* Right: Course Progress */}
        <div className="flex items-center justify-between md:flex-col md:items-end md:justify-center gap-1 shrink-0">
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-muted-foreground">{t.courseProgress}</span>
            <span className="font-mono font-medium text-foreground">
              {completedCount}/{totalLessons} ({progressPercent}%)
            </span>
          </div>
          <div className="h-1.5 w-32 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>
    </header>
  )
}
