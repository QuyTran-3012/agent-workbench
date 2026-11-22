import { Clock } from "lucide-react"

import {
  LessonActions,
  type NeighborLesson,
} from "@/components/engineering-studio/lesson-actions"
import { MarkdownView } from "@/components/engineering-studio/markdown-view"
import { slugify } from "@/components/engineering-studio/slugify"
import { dictionaries, type Locale } from "@/lib/i18n"
import type { LessonSection } from "@/modules/engineering-studio/lesson-sections"
import type { LessonProgressStatus } from "@/modules/engineering-studio/progress"

export interface LessonReaderProps {
  sections: LessonSection[]
  lessonTitle: string
  lessonId: string
  levelTitle?: string
  groupTitle?: string
  estimateMinutes?: number
  locale?: Locale
  isBookmarked: boolean
  status: LessonProgressStatus
  prevLesson?: NeighborLesson
  nextLesson?: NeighborLesson
}

export function LessonReader({
  sections,
  lessonTitle,
  lessonId,
  levelTitle,
  groupTitle,
  estimateMinutes,
  locale = "vi",
  isBookmarked,
  status,
  prevLesson,
  nextLesson,
}: LessonReaderProps) {
  const t = dictionaries[locale].engineeringStudio

  const outlineItems = sections
    .filter((s) => Boolean(s.heading.trim()))
    .map((s) => ({
      heading: s.heading.trim(),
      id: slugify(s.heading.trim()),
    }))

  return (
    <div className="mx-auto flex w-full max-w-7xl gap-8 px-4 py-6 md:px-8">
      {/* Main Reading Column */}
      <div className="min-w-0 flex-1 space-y-6">
        {/* Lesson Header Banner */}
        <header className="space-y-2 border-b border-border/70 pb-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {levelTitle && (
              <span className="rounded bg-muted px-2 py-0.5 font-medium text-foreground">
                {levelTitle}
              </span>
            )}
            {groupTitle && (
              <span className="rounded bg-muted/60 px-2 py-0.5">
                {groupTitle}
              </span>
            )}
            {estimateMinutes !== undefined && estimateMinutes > 0 && (
              <span className="flex items-center gap-1 rounded bg-muted/60 px-2 py-0.5">
                <Clock className="h-3 w-3" />
                <span>
                  {estimateMinutes} {t.minuteRead}
                </span>
              </span>
            )}
          </div>
          <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            {t.lessonLabel} {lessonId} · {lessonTitle}
          </h1>
        </header>

        {/* Content Sections */}
        {sections.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            {t.emptyTab}
          </div>
        ) : (
          <div className="space-y-8">
            {sections.map((section, idx) => {
              const hasHeading = Boolean(section.heading.trim())
              const headingId = hasHeading ? slugify(section.heading.trim()) : undefined

              return (
                <article key={idx} className="space-y-3">
                  {hasHeading && (
                    <h2
                      id={headingId}
                      className="scroll-mt-6 border-b border-border/60 pb-2 text-lg font-bold tracking-tight text-foreground md:text-xl"
                    >
                      {section.heading}
                    </h2>
                  )}
                  <MarkdownView content={section.markdown} locale={locale} />
                </article>
              )
            })}
          </div>
        )}

        {/* Footer actions: Bookmark, Completed/Restart, Prev/Next */}
        <LessonActions
          lessonId={lessonId}
          initialBookmarked={isBookmarked}
          initialStatus={status}
          prevLesson={prevLesson}
          nextLesson={nextLesson}
          locale={locale}
        />
      </div>

      {/* Sticky In-Page Outline (TOC) on Wide Screens */}
      {outlineItems.length > 0 && (
        <aside className="hidden w-64 shrink-0 xl:block">
          <div className="sticky top-6 rounded-lg border border-border/80 bg-card p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t.tableOfContents}
            </h3>
            <nav className="space-y-1.5" aria-label="Table of contents">
              {outlineItems.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className="block text-xs text-muted-foreground transition-colors hover:text-foreground line-clamp-1 py-0.5"
                >
                  {item.heading}
                </a>
              ))}
            </nav>
          </div>
        </aside>
      )}
    </div>
  )
}
