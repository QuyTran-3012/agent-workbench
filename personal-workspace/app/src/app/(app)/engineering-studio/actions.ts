"use server"

import { revalidatePath } from "next/cache"
import { getSessionUser } from "@/server/session"
import { getEnabledModules } from "@/modules/access/user-modules"
import { canAccess } from "@/modules/access/can-access"
import { prisma } from "@/server/db"
import { LearnProgressStatus } from "@/generated/prisma/client"
import {
  assertLessonId,
  markLearningIfNew,
  setLessonStatus,
  toggleBookmark,
} from "@/modules/engineering-studio/progress"
import { loadQuiz } from "@/modules/engineering-studio/quiz/load"
import { gradeQuiz, type QuizGradeResult } from "@/modules/engineering-studio/quiz/grade"
import {
  recordAttempt,
  getQuizStats,
  type QuizStats,
} from "@/modules/engineering-studio/quiz/attempts"

export type ActionResponse<T = unknown> =
  | { success: true; data: T }
  | { success: false; error: string }

const VALID_STATUSES = new Set<string>(Object.values(LearnProgressStatus))

export async function setLessonStatusAction(
  lessonId: string,
  status: LearnProgressStatus
): Promise<ActionResponse<void>> {
  const user = await getSessionUser()
  if (!user) {
    return { success: false, error: "UNAUTHENTICATED" }
  }

  const modules = await getEnabledModules(user.id)
  if (!canAccess({ ...user, modules }, "engineering-studio")) {
    return { success: false, error: "FORBIDDEN" }
  }

  try {
    assertLessonId(lessonId)
    if (!VALID_STATUSES.has(status)) {
      return { success: false, error: "INVALID_INPUT" }
    }
  } catch {
    return { success: false, error: "INVALID_INPUT" }
  }

  try {
    await setLessonStatus(prisma, user.id, lessonId, status)
    revalidatePath("/engineering-studio", "layout")
    return { success: true, data: undefined }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "INTERNAL_ERROR",
    }
  }
}

export async function markLearningAction(
  lessonId: string
): Promise<ActionResponse<void>> {
  const user = await getSessionUser()
  if (!user) {
    return { success: false, error: "UNAUTHENTICATED" }
  }

  const modules = await getEnabledModules(user.id)
  if (!canAccess({ ...user, modules }, "engineering-studio")) {
    return { success: false, error: "FORBIDDEN" }
  }

  try {
    assertLessonId(lessonId)
  } catch {
    return { success: false, error: "INVALID_INPUT" }
  }

  try {
    await markLearningIfNew(prisma, user.id, lessonId)
    revalidatePath("/engineering-studio", "layout")
    return { success: true, data: undefined }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "INTERNAL_ERROR",
    }
  }
}

export async function toggleBookmarkAction(
  lessonId: string
): Promise<ActionResponse<boolean>> {
  const user = await getSessionUser()
  if (!user) {
    return { success: false, error: "UNAUTHENTICATED" }
  }

  const modules = await getEnabledModules(user.id)
  if (!canAccess({ ...user, modules }, "engineering-studio")) {
    return { success: false, error: "FORBIDDEN" }
  }

  try {
    assertLessonId(lessonId)
  } catch {
    return { success: false, error: "INVALID_INPUT" }
  }

  try {
    const isBookmarked = await toggleBookmark(prisma, user.id, lessonId)
    revalidatePath("/engineering-studio", "layout")
    return { success: true, data: isBookmarked }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "INTERNAL_ERROR",
    }
  }
}

export async function submitQuizAction(
  lessonId: string,
  answers: Record<string, unknown>
): Promise<ActionResponse<{ grade: QuizGradeResult; stats: QuizStats }>> {
  const user = await getSessionUser()
  if (!user) {
    return { success: false, error: "UNAUTHENTICATED" }
  }

  const modules = await getEnabledModules(user.id)
  if (!canAccess({ ...user, modules }, "engineering-studio")) {
    return { success: false, error: "FORBIDDEN" }
  }

  try {
    assertLessonId(lessonId)
  } catch {
    return { success: false, error: "INVALID_INPUT" }
  }

  if (
    !answers ||
    typeof answers !== "object" ||
    Array.isArray(answers) ||
    Object.keys(answers).length > 200
  ) {
    return { success: false, error: "INVALID_INPUT" }
  }

  const validatedAnswers: Record<string, number | string> = {}
  for (const [key, val] of Object.entries(answers)) {
    if (typeof key !== "string" || key.length > 200) {
      return { success: false, error: "INVALID_INPUT" }
    }
    if (typeof val === "string") {
      if (val.length > 200) {
        return { success: false, error: "INVALID_INPUT" }
      }
      validatedAnswers[key] = val
    } else if (typeof val === "number") {
      if (!Number.isFinite(val)) {
        return { success: false, error: "INVALID_INPUT" }
      }
      validatedAnswers[key] = val
    } else {
      return { success: false, error: "INVALID_INPUT" }
    }
  }

  try {
    const quiz = await loadQuiz(lessonId)
    if (!quiz) {
      return { success: false, error: "QUIZ_NOT_FOUND" }
    }

    const grade = gradeQuiz(quiz, validatedAnswers)
    await recordAttempt(prisma, user.id, lessonId, grade, validatedAnswers)
    const stats = await getQuizStats(prisma, user.id, lessonId)

    revalidatePath("/engineering-studio", "layout")
    return { success: true, data: { grade, stats } }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "INTERNAL_ERROR",
    }
  }
}
