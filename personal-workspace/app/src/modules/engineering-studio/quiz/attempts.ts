import "server-only"

import type { Prisma, PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { QuizGradeResult } from "./grade"
import { loadQuiz } from "./load"
import { PublicQuiz, toPublicQuiz } from "./schema"

export type QuizStats = {
  last: {
    score: number
    correct: number
    total: number
    createdAt: Date
  } | null
  best: number | null
  attempts: number
}

export async function recordAttempt(
  db: PrismaClient,
  userId: string,
  lessonId: string,
  grade: QuizGradeResult,
  answers: Record<string, unknown>
) {
  const wrongIds = grade.results.filter((r) => !r.correct).map((r) => r.id)

  return await db.learnQuizAttempt.create({
    data: {
      userId,
      lessonId,
      answers: answers as Prisma.InputJsonValue,
      wrongIds,
      correct: grade.correct,
      total: grade.total,
      score: grade.score,
    },
  })
}

export async function getQuizStats(
  db: PrismaClient,
  userId: string,
  lessonId: string
): Promise<QuizStats> {
  const [last, agg] = await Promise.all([
    db.learnQuizAttempt.findFirst({
      where: { userId, lessonId },
      orderBy: { createdAt: "desc" },
      select: {
        score: true,
        correct: true,
        total: true,
        createdAt: true,
      },
    }),
    db.learnQuizAttempt.aggregate({
      where: { userId, lessonId },
      _max: { score: true },
      _count: { id: true },
    }),
  ])

  const attempts = agg._count.id
  if (attempts === 0) {
    return {
      last: null,
      best: null,
      attempts: 0,
    }
  }

  return {
    last: last
      ? {
          score: last.score,
          correct: last.correct,
          total: last.total,
          createdAt: last.createdAt,
        }
      : null,
    best: agg._max.score ?? null,
    attempts,
  }
}

export async function getQuizForPage(
  userId: string,
  lessonId: string
): Promise<{ quiz: PublicQuiz; stats: QuizStats } | null> {
  const quiz = await loadQuiz(lessonId)
  if (!quiz) {
    return null
  }
  const stats = await getQuizStats(prisma, userId, lessonId)
  return {
    quiz: toPublicQuiz(quiz),
    stats,
  }
}
