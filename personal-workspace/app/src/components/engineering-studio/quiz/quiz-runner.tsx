"use client"

import { useState, useTransition } from "react"
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Filter,
  RotateCcw,
  XCircle,
} from "lucide-react"

import { submitQuizAction } from "@/app/(app)/engineering-studio/actions"
import { Button } from "@/components/ui/button"
import { dictionaries, type Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { QuizGradeResult } from "@/modules/engineering-studio/quiz/grade"
import type { PublicQuiz } from "@/modules/engineering-studio/quiz/schema"
import { QuizCard } from "./quiz-card"
import {
  canSubmitQuiz,
  getAnsweredCount,
  getRetryWrongAnswers,
  getUnansweredCount,
} from "./quiz-helpers"
import type { QuizStats } from "./types"

export interface QuizRunnerProps {
  quiz: PublicQuiz
  stats: QuizStats | null
  locale?: Locale
}

export function QuizRunner({
  quiz,
  stats: initialStats,
  locale = "vi",
}: QuizRunnerProps) {
  const t = dictionaries[locale].engineeringStudio

  const [isPending, startTransition] = useTransition()
  const [answers, setAnswers] = useState<Record<string, unknown>>({})
  const [gradeResult, setGradeResult] = useState<QuizGradeResult | null>(null)
  const [currentStats, setCurrentStats] = useState<QuizStats | null>(initialStats)
  const [showOnlyWrong, setShowOnlyWrong] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const isGraded = gradeResult !== null
  const answeredCount = getAnsweredCount(quiz.questions, answers)
  const unansweredCount = getUnansweredCount(quiz.questions, answers)
  const canSubmit = canSubmitQuiz(quiz.questions, answers)

  const handleAnswerChange = (questionId: string, val: number | string) => {
    if (isGraded || isPending) return
    setAnswers((prev) => ({
      ...prev,
      [questionId]: val,
    }))
  }

  const handleSubmit = () => {
    if (!canSubmit || isPending || isGraded) return
    setErrorMessage(null)

    startTransition(async () => {
      const res = await submitQuizAction(quiz.lessonId, answers)
      if (!res.success) {
        setErrorMessage(res.error || t.quiz.submitError)
      } else {
        setGradeResult(res.data.grade)
        setCurrentStats(res.data.stats)
      }
    })
  }

  const handleRetryAll = () => {
    setAnswers({})
    setGradeResult(null)
    setShowOnlyWrong(false)
    setErrorMessage(null)
  }

  const handleRetryWrong = () => {
    if (!gradeResult) return
    const retryAnswers = getRetryWrongAnswers(gradeResult.results, answers)
    setAnswers(retryAnswers)
    setGradeResult(null)
    setShowOnlyWrong(false)
    setErrorMessage(null)
  }

  const wrongCount =
    gradeResult?.results.filter((r) => !r.correct).length ?? 0
  const hasWrongAnswers = wrongCount > 0

  const wrongIdSet = new Set(
    gradeResult?.results.filter((r) => !r.correct).map((r) => r.id) ?? []
  )

  const displayedQuestions =
    isGraded && showOnlyWrong
      ? quiz.questions.filter((q) => wrongIdSet.has(q.id))
      : quiz.questions

  const progressPercent =
    quiz.questions.length > 0
      ? Math.round((answeredCount / quiz.questions.length) * 100)
      : 0

  const statsText =
    currentStats && currentStats.attempts > 0
      ? t.quiz.statsChip
          .replace(
            "{correct}",
            String(currentStats.last?.correct ?? 0)
          )
          .replace(
            "{total}",
            String(currentStats.last?.total ?? quiz.questions.length)
          )
          .replace(
            "{best}",
            String(Math.round((currentStats.best ?? 0) * 100))
          )
      : t.quiz.noStats

  return (
    <div className="space-y-6">
      {/* Quiz Header */}
      <div className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h1 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
              {quiz.title}
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-md border border-border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                {t.quiz.questionCount.replace(
                  "{count}",
                  String(quiz.questions.length)
                )}
              </span>

              {/* Stats Chip */}
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-muted/60 px-3 py-0.5 text-xs text-muted-foreground">
                <Award className="h-3.5 w-3.5 text-primary" />
                <span>{statsText}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Progress Line */}
        <div className="space-y-1.5 pt-2">
          <div className="flex justify-between text-xs font-medium text-muted-foreground">
            <span>
              {t.quiz.progress
                .replace("{answered}", String(answeredCount))
                .replace("{total}", String(quiz.questions.length))}
            </span>
            <span>{progressPercent}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Post-Submit Score Banner */}
      {isGraded && (
        <div
          className={cn(
            "space-y-4 rounded-xl border p-4 sm:p-6 transition-colors",
            gradeResult.passed
              ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-950 dark:text-emerald-50"
              : "border-rose-500/50 bg-rose-500/10 text-rose-950 dark:text-rose-50"
          )}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-full",
                  gradeResult.passed
                    ? "bg-emerald-600 text-white"
                    : "bg-rose-600 text-white"
                )}
              >
                {gradeResult.passed ? (
                  <CheckCircle2 className="h-6 w-6" />
                ) : (
                  <XCircle className="h-6 w-6" />
                )}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-lg font-bold">
                    {t.quiz.scoreSummary
                      .replace("{correct}", String(gradeResult.correct))
                      .replace("{total}", String(gradeResult.total))
                      .replace(
                        "{percent}",
                        String(Math.round(gradeResult.score * 100))
                      )}
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-bold uppercase",
                      gradeResult.passed
                        ? "bg-emerald-600 text-white"
                        : "bg-rose-600 text-white"
                    )}
                  >
                    {gradeResult.passed ? t.quiz.passed : t.quiz.failed}
                  </span>
                </div>
                <p className="text-xs opacity-80">
                  {t.quiz.passScore.replace(
                    "{score}",
                    String(Math.round(quiz.passScore * 100))
                  )}
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-2 sm:pt-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRetryAll}
                className="gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t.quiz.retryAll}
              </Button>

              {hasWrongAnswers && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleRetryWrong}
                  className="gap-1.5"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {t.quiz.retryWrong}
                </Button>
              )}

              {hasWrongAnswers && (
                <Button
                  type="button"
                  variant={showOnlyWrong ? "default" : "outline"}
                  size="sm"
                  onClick={() => setShowOnlyWrong(!showOnlyWrong)}
                  className="gap-1.5"
                >
                  <Filter className="h-3.5 w-3.5" />
                  {t.quiz.filterWrong}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Error Message */}
      {errorMessage && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Questions List */}
      <div className="space-y-4">
        {displayedQuestions.map((q) => {
          const originalIndex = quiz.questions.findIndex(
            (item) => item.id === q.id
          )
          const qResult = gradeResult?.results.find((r) => r.id === q.id)

          return (
            <QuizCard
              key={q.id}
              question={q}
              index={originalIndex >= 0 ? originalIndex : 0}
              answer={answers[q.id]}
              gradeResult={qResult}
              isReadOnly={isGraded || isPending}
              onAnswerChange={handleAnswerChange}
              locale={locale}
            />
          )
        })}
      </div>

      {/* Submit Action Bar */}
      {!isGraded && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
          <div>
            {!canSubmit && (
              <span className="text-xs font-medium text-muted-foreground">
                {t.quiz.remaining.replace(
                  "{count}",
                  String(unansweredCount)
                )}
              </span>
            )}
          </div>
          <Button
            type="button"
            size="default"
            disabled={!canSubmit || isPending}
            onClick={handleSubmit}
            className="w-full sm:w-auto"
          >
            {isPending ? t.quiz.submitting : t.quiz.submit}
          </Button>
        </div>
      )}
    </div>
  )
}
