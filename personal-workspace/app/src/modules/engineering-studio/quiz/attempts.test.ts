import path from "node:path"
import { describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import { gradeQuiz } from "./grade"
import { loadQuiz } from "./load"
import { recordAttempt, getQuizStats } from "./attempts"
import type { Quiz } from "./schema"

const runDbTests = Boolean(process.env.DATABASE_URL_TEST)

describe("Engineering Studio - Quiz Loader & Helper unit tests", () => {
  const fixturesDir = path.resolve(__dirname, "../__fixtures__")

  it("loads fixture quiz successfully", async () => {
    const quiz = await loadQuiz("01", fixturesDir)
    expect(quiz).not.toBeNull()
    expect(quiz?.lessonId).toBe("01")
    expect(quiz?.questions).toHaveLength(3)
  })

  it("returns null when quiz file does not exist", async () => {
    const quiz = await loadQuiz("99", fixturesDir)
    expect(quiz).toBeNull()
  })
})

describe.skipIf(!runDbTests)("Engineering Studio - Quiz Attempts DB integration tests", () => {
  const dummyQuiz: Quiz = {
    lessonId: "01",
    title: "Lesson 01 Quiz",
    passScore: 0.8,
    questions: [
      {
        id: "q1",
        kind: "single",
        prompt: "Question 1",
        choices: ["A", "B"],
        answer: 0,
        explanation: "Exp 1",
      },
      {
        id: "q2",
        kind: "single",
        prompt: "Question 2",
        choices: ["A", "B"],
        answer: 1,
        explanation: "Exp 2",
      },
    ],
  }

  it("records attempts, aggregates stats, and cascades delete on user delete", async () => {
    const userId = `test-quiz-user-${Date.now()}`
    const createdUsers = [userId]

    try {
      // 1. Create test user
      await prisma.user.create({
        data: {
          id: userId,
          name: "Quiz Test User",
          email: `${userId}@test.local`,
        },
      })

      // Initially no stats
      let stats = await getQuizStats(prisma, userId, "01")
      expect(stats).toEqual({
        last: null,
        best: null,
        attempts: 0,
      })

      // 2. First attempt (1 of 2 correct = score 0.5)
      const grade1 = gradeQuiz(dummyQuiz, { q1: 0, q2: 0 })
      expect(grade1.score).toBe(0.5)
      await recordAttempt(prisma, userId, "01", grade1, { q1: 0, q2: 0 })

      stats = await getQuizStats(prisma, userId, "01")
      expect(stats.attempts).toBe(1)
      expect(stats.best).toBe(0.5)
      expect(stats.last?.score).toBe(0.5)
      expect(stats.last?.correct).toBe(1)
      expect(stats.last?.total).toBe(2)

      // 3. Second attempt (2 of 2 correct = score 1.0)
      const grade2 = gradeQuiz(dummyQuiz, { q1: 0, q2: 1 })
      expect(grade2.score).toBe(1.0)
      await recordAttempt(prisma, userId, "01", grade2, { q1: 0, q2: 1 })

      stats = await getQuizStats(prisma, userId, "01")
      expect(stats.attempts).toBe(2)
      expect(stats.best).toBe(1.0)
      expect(stats.last?.score).toBe(1.0)
      expect(stats.last?.correct).toBe(2)

      // 4. Third attempt (0 of 2 correct = score 0.0)
      const grade3 = gradeQuiz(dummyQuiz, { q1: 1, q2: 0 })
      expect(grade3.score).toBe(0.0)
      await recordAttempt(prisma, userId, "01", grade3, { q1: 1, q2: 0 })

      stats = await getQuizStats(prisma, userId, "01")
      expect(stats.attempts).toBe(3)
      expect(stats.best).toBe(1.0) // Best is still 1.0
      expect(stats.last?.score).toBe(0.0) // Last reflects recent attempt

      // 5. Test cascade delete on user delete
      await prisma.user.delete({ where: { id: userId } })

      const remainingAttempts = await prisma.learnQuizAttempt.findMany({
        where: { userId },
      })
      expect(remainingAttempts).toEqual([])
    } finally {
      await prisma.learnQuizAttempt.deleteMany({ where: { userId: { in: createdUsers } } })
      await prisma.user.deleteMany({ where: { id: { in: createdUsers } } })
    }
  })
})
