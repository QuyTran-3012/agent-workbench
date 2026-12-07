import { describe, expect, it } from "vitest"
import { prisma } from "@/server/db"
import { LearnProgressStatus } from "@/generated/prisma/client"
import {
  assertLessonId,
  getProgressMap,
  listBookmarks,
  markLearningIfNew,
  setLessonStatus,
  toggleBookmark,
} from "./progress"

const runDbTests = Boolean(process.env.DATABASE_URL_TEST)

describe("Engineering Studio - Progress unit tests", () => {
  it("validates 2-digit lesson IDs correctly", () => {
    expect(() => assertLessonId("01")).not.toThrow()
    expect(() => assertLessonId("46")).not.toThrow()
    expect(() => assertLessonId("00")).not.toThrow()
    expect(() => assertLessonId("1")).toThrow("INVALID_LESSON_ID")
    expect(() => assertLessonId("100")).toThrow("INVALID_LESSON_ID")
    expect(() => assertLessonId("ab")).toThrow("INVALID_LESSON_ID")
    expect(() => assertLessonId("")).toThrow("INVALID_LESSON_ID")
    expect(() => assertLessonId(null as unknown as string)).toThrow("INVALID_LESSON_ID")
  })
})

describe.skipIf(!runDbTests)("Engineering Studio - Progress DB integration tests", () => {
  it("covers upsert, markLearningIfNew does not downgrade, toggle twice returns false, cascade on user delete", async () => {
    const userId = `test-user-${Date.now()}`
    const createdUsers = [userId]

    try {
      // 1. Create test user
      await prisma.user.create({
        data: {
          id: userId,
          name: "Test User",
          email: `${userId}@test.local`,
        },
      })

      // 2. markLearningIfNew creates 'learning' when no row exists
      await markLearningIfNew(prisma, userId, "01")
      let map = await getProgressMap(prisma, userId)
      expect(map["01"]).toBe("learning")

      // 3. Upsert status to completed
      await setLessonStatus(prisma, userId, "01", LearnProgressStatus.completed)
      map = await getProgressMap(prisma, userId)
      expect(map["01"]).toBe("completed")

      // 4. markLearningIfNew does not downgrade completed status
      await markLearningIfNew(prisma, userId, "01")
      map = await getProgressMap(prisma, userId)
      expect(map["01"]).toBe("completed")

      // 5. Upsert another lesson status
      await setLessonStatus(prisma, userId, "02", LearnProgressStatus.learning)
      map = await getProgressMap(prisma, userId)
      expect(map["02"]).toBe("learning")

      // 6. Toggle bookmark twice
      const firstToggle = await toggleBookmark(prisma, userId, "01")
      expect(firstToggle).toBe(true)
      let bookmarks = await listBookmarks(prisma, userId)
      expect(bookmarks).toEqual(["01"])

      const secondToggle = await toggleBookmark(prisma, userId, "01")
      expect(secondToggle).toBe(false)
      bookmarks = await listBookmarks(prisma, userId)
      expect(bookmarks).toEqual([])

      // 7. Test cascade delete on user delete
      await toggleBookmark(prisma, userId, "03")
      await setLessonStatus(prisma, userId, "03", LearnProgressStatus.completed)

      // Delete user
      await prisma.user.delete({ where: { id: userId } })

      // Check progress and bookmark rows are deleted
      const remainingProgress = await prisma.learnProgress.findMany({
        where: { userId },
      })
      const remainingBookmarks = await prisma.learnBookmark.findMany({
        where: { userId },
      })
      expect(remainingProgress).toEqual([])
      expect(remainingBookmarks).toEqual([])
    } finally {
      // Clean up in case error happened before user.delete
      await prisma.learnBookmark.deleteMany({ where: { userId: { in: createdUsers } } })
      await prisma.learnProgress.deleteMany({ where: { userId: { in: createdUsers } } })
      await prisma.user.deleteMany({ where: { id: { in: createdUsers } } })
    }
  })
})
