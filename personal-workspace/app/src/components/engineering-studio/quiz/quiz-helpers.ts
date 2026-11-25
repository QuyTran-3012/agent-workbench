import type { PublicQuestion } from "@/modules/engineering-studio/quiz/schema"
import type { QuestionGradeResult } from "@/modules/engineering-studio/quiz/grade"

/**
 * Checks whether a question has been answered by the user.
 */
export function isQuestionAnswered(
  question: PublicQuestion,
  answer: unknown
): boolean {
  if (answer === undefined || answer === null) {
    return false
  }

  switch (question.kind) {
    case "single":
    case "grammar": {
      return typeof answer === "number" && Number.isInteger(answer) && answer >= 0
    }
    case "translate": {
      return typeof answer === "string" && answer.trim().length > 0
    }
  }
}

/**
 * Calculates how many questions have valid answers.
 */
export function getAnsweredCount(
  questions: PublicQuestion[],
  answers: Record<string, unknown>
): number {
  return questions.filter((q) => isQuestionAnswered(q, answers[q.id])).length
}

/**
 * Calculates how many questions are still unanswered.
 */
export function getUnansweredCount(
  questions: PublicQuestion[],
  answers: Record<string, unknown>
): number {
  return questions.length - getAnsweredCount(questions, answers)
}

/**
 * Checks if the quiz can be submitted (all questions answered).
 */
export function canSubmitQuiz(
  questions: PublicQuestion[],
  answers: Record<string, unknown>
): boolean {
  if (questions.length === 0) {
    return false
  }
  return getUnansweredCount(questions, answers) === 0
}

/**
 * Filters existing answers to retain only those that were graded as correct,
 * clearing the wrong ones for retry.
 */
export function getRetryWrongAnswers(
  results: QuestionGradeResult[],
  currentAnswers: Record<string, unknown>
): Record<string, unknown> {
  const nextAnswers: Record<string, unknown> = {}
  for (const res of results) {
    if (res.correct && currentAnswers[res.id] !== undefined) {
      nextAnswers[res.id] = currentAnswers[res.id]
    }
  }
  return nextAnswers
}

/**
 * Returns human-readable representation of the correct answer.
 */
export function getCorrectChoiceText(
  question: PublicQuestion,
  correctAnswer: number | string
): string {
  if (question.kind === "single" || question.kind === "grammar") {
    const choice = question.choices.find((c) => c.choiceId === correctAnswer)
    return choice?.text ?? String(correctAnswer)
  }
  return String(correctAnswer)
}
