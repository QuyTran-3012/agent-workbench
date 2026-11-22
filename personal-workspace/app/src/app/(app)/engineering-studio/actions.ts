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
