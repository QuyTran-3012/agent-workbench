import "server-only"

import { prisma } from "@/server/db"

export type StudioRecentVideoDTO = {
  id: string
  title: string
  status: string
  updatedAt: string
}

export type StudioActiveJobDTO = {
  id: string
  type: string
  safeTypeName: string
  status: string
  videoId: string | null
  videoTitle: string | null
  createdAt: string
}

export type StudioTodaySummaryDTO = {
  recentVideos: StudioRecentVideoDTO[]
  activeJobs: StudioActiveJobDTO[]
}

const SAFE_JOB_TYPE_NAMES: Record<string, { vi: string; en: string }> = {
  script_generate: { vi: "Tạo kịch bản video", en: "Script generation" },
  ai_check: { vi: "Kiểm tra kết nối AI", en: "AI connection check" },
  clip_generate: { vi: "Sinh clip AI Muse", en: "AI clip generation" },
  leaf_export: { vi: "Xuất bản video", en: "Video export" },
  video_render: { vi: "Dựng video Remotion", en: "Video render" },
}

export function getSafeJobTypeName(
  type: string,
  locale: "vi" | "en" = "vi"
): string {
  const match = SAFE_JOB_TYPE_NAMES[type]
  if (match) {
    return match[locale] || match.vi
  }
  return locale === "vi" ? "Tác vụ xử lý video" : "Video processing task"
}

/**
 * Read-only adapter for Studio (YouTube) summary on Today dashboard.
 * Queries recent videos and active/failed jobs strictly scoped to the owner.
 * Never exposes raw payload, log, secrets, cookies, or triggers any background jobs.
 */
export async function getStudioTodaySummaryForOwner(
  userId: string,
  locale: "vi" | "en" = "vi"
): Promise<StudioTodaySummaryDTO> {
  const [videos, jobs] = await Promise.all([
    // 5 most recently updated videos for this user
    prisma.studioVideo.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      take: 5,
      select: {
        id: true,
        name: true,
        status: true,
        updatedAt: true,
      },
    }),
    // 5 active or failed jobs for this user
    prisma.studioJob.findMany({
      where: {
        userId,
        status: { in: ["queued", "running", "failed"] },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        type: true,
        status: true,
        videoId: true,
        createdAt: true,
      },
    }),
  ])

  // Look up video names strictly scoped to the querying user (owner isolation)
  const referencedVideoIds = Array.from(
    new Set(jobs.map((j) => j.videoId).filter((id): id is string => Boolean(id)))
  )
  const relatedVideos =
    referencedVideoIds.length > 0
      ? await prisma.studioVideo.findMany({
          where: {
            id: { in: referencedVideoIds },
            userId, // Enforce owner boundary: never resolve foreign user's video
          },
          select: { id: true, name: true },
        })
      : []
  const videoNameMap = new Map(relatedVideos.map((v) => [v.id, v.name]))

  const recentVideos: StudioRecentVideoDTO[] = videos.map((v) => ({
    id: v.id,
    title: v.name,
    status: v.status,
    updatedAt: v.updatedAt.toISOString(),
  }))

  const activeJobs: StudioActiveJobDTO[] = jobs.map((j) => {
    // If a job references a video owned by another user, redact both videoId and videoTitle
    // to prevent cross-owner ID/title/link leakage.
    const isOwnerVideo = Boolean(j.videoId && videoNameMap.has(j.videoId))
    return {
      id: j.id,
      type: j.type,
      safeTypeName: getSafeJobTypeName(j.type, locale),
      status: j.status,
      videoId: isOwnerVideo ? j.videoId : null,
      videoTitle: isOwnerVideo ? (videoNameMap.get(j.videoId!) ?? null) : null,
      createdAt: j.createdAt.toISOString(),
    }
  })

  return {
    recentVideos,
    activeJobs,
  }
}
