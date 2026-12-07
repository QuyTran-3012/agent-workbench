import "server-only"

import type { PrismaClient } from "@/generated/prisma/client"
import { LearnProgressStatus } from "@/generated/prisma/client"

export const LESSON_ID_RE = /^\d{2}$/

export function assertLessonId(id: string): void {
  if (typeof id !== "string" || !LESSON_ID_RE.test(id)) {
    throw new Error(`INVALID_LESSON_ID: "${id}" is not a valid 2-digit lesson id`)
  }
}

export type LessonProgressStatus = "not_started" | "learning" | "completed"

export async function getProgressMap(
  db: PrismaClient,
  userId: string
): Promise<Record<string, LessonProgressStatus>> {
  const rows = await db.learnProgress.findMany({
    where: { userId },
    select: { lessonId: true, status: true },
  })

  const result: Record<string, LessonProgressStatus> = {}
  for (const row of rows) {
    result[row.lessonId] = row.status as LessonProgressStatus
  }
  return result
}

export async function setLessonStatus(
  db: PrismaClient,
  userId: string,
  lessonId: string,
  status: LearnProgressStatus
): Promise<void> {
  assertLessonId(lessonId)
  await db.learnProgress.upsert({
    where: {
      userId_lessonId: { userId, lessonId },
    },
    create: {
      userId,
      lessonId,
      status,
    },
    update: {
      status,
    },
  })
}

export async function markLearningIfNew(
  db: PrismaClient,
  userId: string,
  lessonId: string
): Promise<void> {
  assertLessonId(lessonId)
  const existing = await db.learnProgress.findUnique({
    where: {
      userId_lessonId: { userId, lessonId },
    },
    select: { status: true },
  })

  if (!existing) {
    await db.learnProgress.create({
      data: {
        userId,
        lessonId,
        status: LearnProgressStatus.learning,
      },
    })
  }
}

export async function toggleBookmark(
  db: PrismaClient,
  userId: string,
  lessonId: string
): Promise<boolean> {
  assertLessonId(lessonId)
  const existing = await db.learnBookmark.findUnique({
    where: {
      userId_lessonId: { userId, lessonId },
    },
    select: { lessonId: true },
  })

  if (existing) {
    await db.learnBookmark.delete({
      where: {
        userId_lessonId: { userId, lessonId },
      },
    })
    return false
  }

  await db.learnBookmark.create({
    data: {
      userId,
      lessonId,
    },
  })
  return true
}

export async function listBookmarks(
  db: PrismaClient,
  userId: string
): Promise<string[]> {
  const rows = await db.learnBookmark.findMany({
    where: { userId },
    select: { lessonId: true },
    orderBy: { createdAt: "asc" },
  })
  return rows.map((r) => r.lessonId)
}
