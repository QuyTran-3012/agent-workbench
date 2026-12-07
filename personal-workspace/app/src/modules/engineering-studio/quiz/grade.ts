import { Quiz, QuizQuestion } from "./schema"

export function normalizeTranslation(s: string): string {
  let str = s.normalize("NFC").toLowerCase().trim().replace(/\s+/g, " ")
  // Strip trailing . ! ?
  str = str.replace(/[.!?]+$/, "").trim()
  // Strip leading "a ", "an ", "the "
  str = str.replace(/^(?:a|an|the)\s+/, "").trim()
  return str.replace(/\s+/g, " ")
}

export type QuestionGradeResult = {
  id: string
  correct: boolean
  given: number | string | null
  correctAnswer: number | string
  explanation: string
}

export type QuizGradeResult = {
  correct: number
  total: number
  score: number
  passed: boolean
  results: QuestionGradeResult[]
}

export function gradeQuiz(
  quiz: Quiz,
  answers: Record<string, number | string | unknown>
): QuizGradeResult {
  const results: QuestionGradeResult[] = quiz.questions.map((q: QuizQuestion) => {
    const rawGiven = answers[q.id]
    const given =
      typeof rawGiven === "number" || typeof rawGiven === "string"
        ? rawGiven
        : null

    switch (q.kind) {
      case "single":
      case "grammar": {
        const isCorrect =
          (typeof given === "number" && Number.isInteger(given) && given === q.answer) ||
          (typeof given === "string" &&
            /^\d+$/.test(given.trim()) &&
            parseInt(given.trim(), 10) === q.answer)

        return {
          id: q.id,
          correct: isCorrect,
          given,
          correctAnswer: q.answer,
          explanation: q.explanation,
        }
      }
      case "translate": {
        const normGiven = typeof given === "string" ? normalizeTranslation(given) : ""
        const isCorrect =
          normGiven.length > 0 &&
          q.accepted.some((acc) => normalizeTranslation(acc) === normGiven)

        return {
          id: q.id,
          correct: isCorrect,
          given,
          correctAnswer: q.accepted[0],
          explanation: q.explanation,
        }
      }
    }
  })

  const total = quiz.questions.length
  const correct = results.filter((r) => r.correct).length
  const score = total > 0 ? correct / total : 0
  const passed = score >= quiz.passScore

  return {
    correct,
    total,
    score,
    passed,
    results,
  }
}
