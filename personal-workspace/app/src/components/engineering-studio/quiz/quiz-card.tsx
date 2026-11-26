"use client"

import { useState } from "react"
import { CheckCircle2, ChevronDown, ChevronUp, HelpCircle, XCircle } from "lucide-react"

import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { dictionaries, type Locale } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { QuestionGradeResult } from "@/modules/engineering-studio/quiz/grade"
import type { PublicQuestion } from "@/modules/engineering-studio/quiz/schema"

export interface QuizCardProps {
  question: PublicQuestion
  index: number
  answer: unknown
  gradeResult?: QuestionGradeResult
  isReadOnly: boolean
  onAnswerChange: (questionId: string, answer: number | string) => void
  locale?: Locale
}

export function QuizCard({
  question,
  index,
  answer,
  gradeResult,
  isReadOnly,
  onAnswerChange,
  locale = "vi",
}: QuizCardProps) {
  const t = dictionaries[locale].engineeringStudio
  const [showHint, setShowHint] = useState(false)
  const [showExplanation, setShowExplanation] = useState(false)

  const isGraded = gradeResult !== undefined
  const isCorrect = gradeResult?.correct ?? false

  const getBadgeConfig = () => {
    switch (question.kind) {
      case "single":
        return {
          label: t.quiz.typeSingle,
          className:
            "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300",
        }
      case "translate":
        return {
          label: t.quiz.typeTranslate,
          className:
            "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300",
        }
      case "grammar":
        return {
          label: t.quiz.typeGrammar,
          className:
            "border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-900/60 dark:bg-purple-950/40 dark:text-purple-300",
        }
    }
  }

  const badgeConfig = getBadgeConfig()

  return (
    <Card
      className={cn(
        "transition-colors",
        isGraded &&
          (isCorrect
            ? "border-emerald-500/60 bg-emerald-500/[0.03] dark:border-emerald-500/40 dark:bg-emerald-500/[0.05]"
            : "border-rose-500/60 bg-rose-500/[0.03] dark:border-rose-500/40 dark:bg-rose-500/[0.05]")
      )}
    >
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-3">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-xs tracking-wider text-muted-foreground uppercase">
            #{index + 1}
          </span>
          <span
            className={cn(
              "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium",
              badgeConfig.className
            )}
          >
            {badgeConfig.label}
          </span>
        </div>

        {isGraded && (
          <div className="flex items-center gap-1.5 text-xs font-medium">
            {isCorrect ? (
              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                {t.quiz.passed}
              </span>
            ) : (
              <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400">
                <XCircle className="h-4 w-4" />
                {t.quiz.failed}
              </span>
            )}
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {/* Question Prompt */}
        <div className="text-sm font-medium leading-relaxed text-foreground md:text-base">
          {question.kind === "translate" ? question.promptVi : question.prompt}
        </div>

        {/* Question Input */}
        {question.kind === "translate" ? (
          <div className="space-y-3">
            {/* Optional Hint Toggle */}
            {question.hint && (
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setShowHint(!showHint)}
                  aria-expanded={showHint}
                  className="flex items-center gap-1.5 text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  {showHint ? t.quiz.hideHint : t.quiz.hint}
                </button>
                {showHint && (
                  <div className="rounded-md border border-border/60 bg-muted/60 p-2.5 text-xs text-muted-foreground italic">
                    <span className="font-semibold text-foreground not-italic">
                      {t.quiz.hint}:
                    </span>{" "}
                    {question.hint}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Input
                type="text"
                value={typeof answer === "string" ? answer : ""}
                onChange={(e) => onAnswerChange(question.id, e.target.value)}
                disabled={isReadOnly}
                placeholder={t.quiz.translatePlaceholder}
                className={cn(
                  "w-full",
                  isGraded &&
                    (isCorrect
                      ? "border-emerald-500/60 focus-visible:ring-emerald-500/30"
                      : "border-rose-500/60 focus-visible:ring-rose-500/30")
                )}
              />

              {isGraded && !isCorrect && (
                <div className="space-y-1 pt-1 text-xs">
                  <div className="font-medium text-rose-600 dark:text-rose-400">
                    {t.quiz.yourAnswer}{" "}
                    <span className="font-normal italic">
                      &ldquo;{typeof answer === "string" ? answer : ""}&rdquo;
                    </span>
                  </div>
                  <div className="font-medium text-emerald-600 dark:text-emerald-400">
                    {t.quiz.correctAnswer}{" "}
                    <span className="font-semibold">
                      {String(gradeResult.correctAnswer)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Single / Grammar Question Radio Group */
          <div
            role="radiogroup"
            aria-label={question.prompt}
            className="space-y-2"
          >
            {question.choices.map((choice) => {
              const isSelected = answer === choice.choiceId
              const isChoiceCorrect =
                isGraded && gradeResult.correctAnswer === choice.choiceId
              const isSelectedWrong =
                isGraded && isSelected && !gradeResult.correct

              let itemStyle =
                "border-border bg-card text-card-foreground hover:bg-muted/50"
              if (!isGraded && isSelected) {
                itemStyle =
                  "border-primary bg-primary/5 text-foreground ring-1 ring-primary"
              } else if (isGraded) {
                if (isChoiceCorrect) {
                  itemStyle =
                    "border-emerald-500/70 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100 font-medium"
                } else if (isSelectedWrong) {
                  itemStyle =
                    "border-rose-500/70 bg-rose-500/10 text-rose-950 dark:text-rose-100 line-through"
                } else {
                  itemStyle = "border-border/60 opacity-60"
                }
              }

              return (
                <label
                  key={choice.choiceId}
                  className={cn(
                    "relative flex items-center gap-3 rounded-lg border p-3 text-sm transition-colors",
                    isReadOnly ? "cursor-default" : "cursor-pointer",
                    itemStyle
                  )}
                >
                  <input
                    type="radio"
                    name={`question-${question.id}`}
                    value={choice.choiceId}
                    checked={isSelected}
                    onChange={() =>
                      onAnswerChange(question.id, choice.choiceId)
                    }
                    disabled={isReadOnly}
                    className="sr-only"
                  />
                  <div
                    className={cn(
                      "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors",
                      isSelected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-muted-foreground/40",
                      isGraded &&
                        isChoiceCorrect &&
                        "border-emerald-600 bg-emerald-600 text-white",
                      isGraded &&
                        isSelectedWrong &&
                        "border-rose-600 bg-rose-600 text-white"
                    )}
                  >
                    {isSelected && (
                      <div className="h-1.5 w-1.5 rounded-full bg-current" />
                    )}
                  </div>
                  <span className="flex-1 leading-relaxed">{choice.text}</span>
                </label>
              )
            })}
          </div>
        )}

        {/* Explanation Section */}
        {isGraded && (
          <div>
            {!isCorrect ? (
              /* Wrong question: explanation always visible */
              <div className="mt-3 space-y-1 rounded-lg border border-border/50 bg-muted/60 p-3 text-sm text-muted-foreground">
                <div className="font-semibold text-foreground text-xs uppercase tracking-wider">
                  {t.quiz.explanation}
                </div>
                <div className="leading-relaxed">
                  {gradeResult.explanation}
                </div>
              </div>
            ) : (
              /* Correct question: explanation collapsible */
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowExplanation(!showExplanation)}
                  aria-expanded={showExplanation}
                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  {showExplanation ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                  {showExplanation
                    ? t.quiz.hideExplanation
                    : t.quiz.viewExplanation}
                </button>
                {showExplanation && (
                  <div className="mt-2 rounded-md border border-border/40 bg-muted/40 p-2.5 text-xs leading-relaxed text-muted-foreground">
                    {gradeResult.explanation}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
