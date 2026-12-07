import {
  LessonActions,
  type NeighborLesson,
} from "@/components/engineering-studio/lesson-actions"
import { MarkdownView } from "@/components/engineering-studio/markdown-view"
import { QuizRunner } from "@/components/engineering-studio/quiz/quiz-runner"
import type { QuizStats } from "@/components/engineering-studio/quiz/types"
import { RunnableExampleList } from "@/components/engineering-studio/code-runner/runnable-example-list"
import { slugify } from "@/components/engineering-studio/slugify"
import { dictionaries, type Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { RunnableExample } from "@/modules/engineering-studio/examples/schema"
import type { LessonSection } from "@/modules/engineering-studio/lesson-sections"
import type { LessonProgressStatus } from "@/modules/engineering-studio/progress"
import type { PublicQuiz } from "@/modules/engineering-studio/quiz/schema"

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
  hasLab?: boolean
  practiceHref?: string
  activeTab?: string
  quiz?: PublicQuiz | null
  quizStats?: QuizStats | null
  examples?: RunnableExample[] | null
}

export function LessonReader({
  sections,
  lessonId,
  locale = "vi",
  isBookmarked,
  status,
  prevLesson,
  nextLesson,
  hasLab = false,
  practiceHref,
  activeTab,
  quiz,
  quizStats,
  examples,
}: LessonReaderProps) {
  const t = dictionaries[locale].engineeringStudio

  const outlineItems = sections
    .filter((s) => Boolean(s.heading.trim()))
    .map((s) => ({
      heading: s.heading.trim(),
      id: slugify(s.heading.trim()),
    }))

  const hasExamples = Boolean(examples && examples.length > 0 && activeTab === "code")
  const hasQuiz = Boolean(quiz && activeTab === "quiz")
  const hasAnyContent = sections.length > 0 || hasQuiz || hasExamples

  return (
    <div
      className={cn(
        hasLab
          ? "w-full px-4 py-6"
          : "mx-auto flex w-full max-w-7xl gap-8 px-4 py-6 md:px-8"
      )}
    >
      {/* Main Reading Column */}
      <div className="min-w-0 flex-1 space-y-6">
        {/* Runnable Examples above existing sections when on code tab */}
        {hasExamples && (
          <RunnableExampleList
            examples={examples!}
            locale={locale}
          />
        )}

        {/* Quiz Runner above existing sections when quiz is present */}
        {hasQuiz && (
          <QuizRunner
            quiz={quiz!}
            stats={quizStats ?? null}
            locale={locale}
          />
        )}

        {/* Content Sections */}
        {!hasAnyContent ? (
          <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            {t.emptyTab}
          </div>
        ) : (
          sections.length > 0 && (
            <div className="space-y-8">
              {quiz && (
                <h2 className="border-b border-border/60 pb-2 text-lg font-bold tracking-tight text-foreground md:text-xl">
                  {t.quiz.essayQuestions}
                </h2>
              )}
              {sections.map((section, idx) => {
                const hasHeading = Boolean(section.heading.trim())
                const headingId = hasHeading
                  ? slugify(section.heading.trim())
                  : undefined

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
                    <MarkdownView
                      content={section.markdown}
                      locale={locale}
                      practiceHref={practiceHref}
                    />
                  </article>
                )
              })}
            </div>
          )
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

      {/* Sticky In-Page Outline (TOC) on Wide Screens (only when no lab) */}
      {!hasLab && outlineItems.length > 0 && (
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
