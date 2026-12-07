export interface QuizStats {
  last: {
    score: number
    correct: number
    total: number
    createdAt: Date | string
  } | null
  best: number | null
  attempts: number
}
