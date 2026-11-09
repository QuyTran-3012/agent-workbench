import type { PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"

export const PIPELINES = [
  { id: "ai_muse", enabled: true },
  { id: "vietsub", enabled: false },
  { id: "news", enabled: false },
  { id: "blender", enabled: false },
] as const

export type PipelineId = (typeof PIPELINES)[number]["id"]

export type CreateVideoInput = {
  idea: string
  style: string
  aspect: "16:9" | "9:16"
  language: "vi" | "en"
}

export type VideoListItem = {
  id: string
  name: string
  status: string
  aspect: string
  createdAt: Date
}

function isConflictError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false
  const errorObj = err as { code?: string; message?: string }
  if (errorObj.code === "P2002" || errorObj.code === "P2034") {
    return true
  }
  const message = String(errorObj.message || "")
  if (
    message.includes("Unique constraint") ||
    message.includes("unique constraint") ||
    message.includes("could not serialize access") ||
    message.includes("deadlock detected")
  ) {
    return true
  }
  return false
}

/**
 * Tạo một video mới cho userId trong transaction an toàn tranh chấp.
 * Tự động tính index = max + 1 và đặt tên video theo định dạng "video-muse-ai-N".
 * Thử lại tối đa 5 lần nếu gặp xung đột P2002 khi nhiều lệnh tạo video chạy song song.
 */
export async function createVideo(
  db: PrismaClient,
  userId: string,
  input: CreateVideoInput
): Promise<{ id: string; name: string }> {
  if (!input || typeof input !== "object") {
    throw new Error("INVALID_VIDEO_INPUT")
  }

  if (typeof input.idea !== "string" || typeof input.style !== "string") {
    throw new Error("INVALID_VIDEO_INPUT")
  }

  const trimmedIdea = input.idea.trim()
  const trimmedStyle = input.style.trim()

  if (trimmedIdea.length < 1 || trimmedIdea.length > 4000) {
    throw new Error("INVALID_VIDEO_INPUT")
  }

  if (trimmedStyle.length > 500) {
    throw new Error("INVALID_VIDEO_INPUT")
  }

  if (input.aspect !== "16:9" && input.aspect !== "9:16") {
    throw new Error("INVALID_VIDEO_INPUT")
  }

  if (input.language !== "vi" && input.language !== "en") {
    throw new Error("INVALID_VIDEO_INPUT")
  }

  const maxAttempts = 5
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const created = await db.$transaction(async (tx) => {
        const agg = await tx.studioVideo.aggregate({
          where: { userId },
          _max: { index: true },
        })
        const nextIndex = (agg._max.index ?? 0) + 1
        const name = `video-muse-ai-${nextIndex}`

        return await tx.studioVideo.create({
          data: {
            userId,
            index: nextIndex,
            name,
            pipeline: "ai_muse",
            idea: trimmedIdea,
            style: trimmedStyle,
            aspect: input.aspect,
            language: input.language,
            status: "draft",
          },
          select: { id: true, name: true },
        })
      })

      return created
    } catch (err) {
      if (attempt < maxAttempts && isConflictError(err)) {
        const delayMs = attempt * 15 + Math.floor(Math.random() * 25)
        await new Promise((resolve) => setTimeout(resolve, delayMs))
        continue
      }
      throw err
    }
  }

  throw new Error("FAILED_TO_CREATE_VIDEO")
}

/**
 * Trả danh sách video của userId, sắp xếp mới nhất trước (createdAt desc, index desc).
 */
export async function listVideos(
  userId: string,
  db: PrismaClient = prisma
): Promise<VideoListItem[]> {
  return await db.studioVideo.findMany({
    where: { userId },
    select: {
      id: true,
      name: true,
      status: true,
      aspect: true,
      createdAt: true,
    },
    orderBy: [{ createdAt: "desc" }, { index: "desc" }],
  })
}
