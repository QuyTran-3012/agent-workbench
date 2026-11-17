"use server"

import { requireStudioUser } from "@/modules/studio/access"
import { prisma } from "@/server/db"

export type MuseRunLogItem = {
  id: string
  status: string
  error: string | null
  createdAt: Date
  startedAt: Date | null
  finishedAt: Date | null
  log: unknown
}

export type ListMuseRunLogsResult =
  | {
      ok: true
      runs: MuseRunLogItem[]
      jobs: MuseRunLogItem[]
    }
  | {
      ok: false
      code: "NOT_FOUND"
    }

/**
 * Lấy tối đa 20 lượt chạy muse_clips mới nhất cho video thuộc sở hữu của người dùng hiện tại.
 */
export async function listMuseRunLogs(
  videoId: string
): Promise<ListMuseRunLogsResult> {
  const user = await requireStudioUser()

  if (!videoId || typeof videoId !== "string") {
    return { ok: false, code: "NOT_FOUND" }
  }

  // Xác minh video tồn tại và thuộc quyền sở hữu của user
  const video = await prisma.studioVideo.findFirst({
    where: {
      id: videoId,
      userId: user.id,
    },
    select: { id: true },
  })

  if (!video) {
    return { ok: false, code: "NOT_FOUND" }
  }

  const jobs = await prisma.studioJob.findMany({
    where: {
      videoId,
      userId: user.id,
      type: "muse_clips",
    },
    orderBy: {
      createdAt: "desc",
    },
    take: 20,
    select: {
      id: true,
      status: true,
      error: true,
      createdAt: true,
      startedAt: true,
      finishedAt: true,
      log: true,
    },
  })

  return {
    ok: true,
    runs: jobs,
    jobs,
  }
}
