"use server"

import { revalidatePath } from "next/cache"
import type { PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { getStudioUser } from "./access"
import { sceneClipState } from "./clips"
import { enqueueJob } from "./jobs"
import { buildScenePrompt } from "./prompt"
import type { DialogueLine } from "./script-schema"
import { withVideoLock } from "./video-lock"
import { requirePipeline } from "./videos"

export type SendToMuseResult =
  | { ok: true; jobId: string }
  | {
      ok: false
      code:
        | "FORBIDDEN"
        | "NOT_FOUND"
        | "INVALID_STATUS"
        | "NO_MUSE_ACCOUNT"
        | "BUSY"
        | "NOTHING_TO_DO"
    }

export type RegenerateSceneResult =
  | { ok: true; jobId: string }
  | {
      ok: false
      code:
        | "FORBIDDEN"
        | "NOT_FOUND"
        | "INVALID_STATUS"
        | "NO_MUSE_ACCOUNT"
        | "BUSY"
    }

export type SelectClipResult =
  | { ok: true }
  | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" | "BUSY" }

export type SetVideoMuseAccountResult =
  | { ok: true }
  | {
      ok: false
      code: "FORBIDDEN" | "NOT_FOUND" | "INVALID_ACCOUNT" | "BUSY"
    }

/**
 * Gửi video sang Muse để sinh clip cho các cảnh chưa có hoặc cần làm lại.
 */
export async function sendToMuse(videoId: string): Promise<SendToMuseResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  if (!videoId || typeof videoId !== "string") {
    return { ok: false, code: "NOT_FOUND" }
  }

  const result = await withVideoLock(prisma, videoId, async (tx) => {
    const video = await tx.studioVideo.findFirst({
      where: { id: videoId, userId: user.id },
      select: {
        id: true,
        pipeline: true,
        status: true,
        style: true,
        aspect: true,
        language: true,
        museAccountId: true,
        museNoVoice: true,
      },
    })
    if (!video) {
      return { ok: false, code: "NOT_FOUND" } as const
    }
    requirePipeline(video, "ai_muse")

    if (video.status !== "awaiting_review" && video.status !== "editing") {
      return { ok: false, code: "INVALID_STATUS" } as const
    }

    const scenes = await tx.studioScene.findMany({
      where: { videoId: video.id },
      orderBy: { position: "asc" },
      select: {
        id: true,
        action: true,
        duration: true,
        characterIds: true,
        settingId: true,
        dialogue: true,
        continuity: true,
        transitionMode: true,
        needsFix: true,
        selectedClipId: true,
      },
    })
    if (scenes.length === 0) {
      return { ok: false, code: "NOTHING_TO_DO" } as const
    }

    if (!video.museAccountId) {
      return { ok: false, code: "NO_MUSE_ACCOUNT" } as const
    }

    const account = await tx.studioMuseAccount.findFirst({
      where: { id: video.museAccountId, userId: user.id },
      select: { id: true },
    })
    if (!account) {
      return { ok: false, code: "NO_MUSE_ACCOUNT" } as const
    }

    const busyJob = await tx.studioJob.findFirst({
      where: {
        videoId: video.id,
        userId: user.id,
        status: { in: ["queued", "running"] },
      },
      select: { id: true },
    })
    if (busyJob) {
      return { ok: false, code: "BUSY" } as const
    }

    // Chạy truy vấn tuần tự trên tx thay vì getVideoForUser(include lồng nhau) để tránh cảnh báo pg đồng thời.
    const selectedClipIds = scenes
      .map((s) => s.selectedClipId)
      .filter((id): id is string => typeof id === "string")
    const selectedClips =
      selectedClipIds.length > 0
        ? await tx.studioClip.findMany({
            where: { id: { in: selectedClipIds } },
            select: { id: true, prompt: true },
          })
        : []
    const clipById = new Map(selectedClips.map((c) => [c.id, c]))

    const libraryItems = await tx.studioLibraryItem.findMany({
      where: { userId: user.id },
      select: { id: true, kind: true, description: true },
    })
    const itemMap = new Map(libraryItems.map((item) => [item.id, item]))

    const language = video.language === "en" ? "en" : "vi"
    const aspect = video.aspect === "9:16" ? "9:16" : "16:9"
    const needsRun = scenes.some((scene, index) => {
      const characters = scene.characterIds
        .map((charId) => itemMap.get(charId))
        .filter(
          (item): item is NonNullable<typeof item> =>
            Boolean(item && item.kind === "character")
        )
        .map((item) => ({ description: item.description }))
      const settingItem = scene.settingId
        ? itemMap.get(scene.settingId)
        : undefined
      const setting =
        settingItem && settingItem.kind === "setting"
          ? { description: settingItem.description }
          : null
      const dialogue: DialogueLine[] = Array.isArray(scene.dialogue)
        ? (scene.dialogue as unknown as DialogueLine[])
        : []
      const prompt = buildScenePrompt({
        action: scene.action,
        characters,
        setting,
        dialogue,
        language,
        style: video.style,
        aspect,
        duration: scene.duration ?? 10,
        previousContinuity: scenes[index - 1]?.continuity ?? null,
        noVoice: video.museNoVoice,
        continuity: scene.continuity,
        transitionMode: scene.transitionMode,
      })
      const selectedClip = scene.selectedClipId
        ? (clipById.get(scene.selectedClipId) ?? null)
        : null
      const clipState = sceneClipState(
        { needsFix: Boolean(scene.needsFix) },
        selectedClip,
        prompt
      )
      return (
        clipState === "none" ||
        clipState === "stale" ||
        clipState === "needs_fix"
      )
    })
    if (!needsRun) {
      return { ok: false, code: "NOTHING_TO_DO" } as const
    }

    const { id: jobId } = await enqueueJob(tx as unknown as PrismaClient, {
      userId: user.id,
      type: "muse_clips",
      videoId: video.id,
      payload: {},
    })

    return { ok: true, jobId } as const
  })

  if (result.ok) {
    revalidatePath(`/youtube/videos/${videoId}`)
  }
  return result
}

/**
 * Sinh lại clip cho một cảnh cụ thể trong video.
 */
export async function regenerateScene(
  videoId: string,
  sceneId: string
): Promise<RegenerateSceneResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  if (
    !videoId ||
    typeof videoId !== "string" ||
    !sceneId ||
    typeof sceneId !== "string"
  ) {
    return { ok: false, code: "NOT_FOUND" }
  }

  const result = await withVideoLock(prisma, videoId, async (tx) => {
    const video = await tx.studioVideo.findFirst({
      where: { id: videoId, userId: user.id },
      select: { id: true, pipeline: true, status: true, museAccountId: true },
    })
    if (!video) {
      return { ok: false, code: "NOT_FOUND" } as const
    }
    requirePipeline(video, "ai_muse")

    if (video.status !== "awaiting_review" && video.status !== "editing") {
      return { ok: false, code: "INVALID_STATUS" } as const
    }

    if (!video.museAccountId) {
      return { ok: false, code: "NO_MUSE_ACCOUNT" } as const
    }

    const account = await tx.studioMuseAccount.findFirst({
      where: { id: video.museAccountId, userId: user.id },
      select: { id: true },
    })
    if (!account) {
      return { ok: false, code: "NO_MUSE_ACCOUNT" } as const
    }

    const busyJob = await tx.studioJob.findFirst({
      where: {
        videoId: video.id,
        userId: user.id,
        status: { in: ["queued", "running"] },
      },
      select: { id: true },
    })
    if (busyJob) {
      return { ok: false, code: "BUSY" } as const
    }

    const scene = await tx.studioScene.findFirst({
      where: { id: sceneId, videoId: video.id },
      select: { id: true },
    })
    if (!scene) {
      return { ok: false, code: "NOT_FOUND" } as const
    }

    const { id: jobId } = await enqueueJob(tx as unknown as PrismaClient, {
      userId: user.id,
      type: "muse_clips",
      videoId: video.id,
      payload: { sceneIds: [sceneId] },
    })

    return { ok: true, jobId } as const
  })

  if (result.ok) {
    revalidatePath(`/youtube/videos/${videoId}`)
  }
  return result
}

/**
 * Chọn phiên bản clip hoạt động cho một cảnh.
 */
export async function selectClip(
  sceneId: string,
  clipId: string
): Promise<SelectClipResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  if (
    !sceneId ||
    typeof sceneId !== "string" ||
    !clipId ||
    typeof clipId !== "string"
  ) {
    return { ok: false, code: "NOT_FOUND" }
  }

  const clip = await prisma.studioClip.findFirst({
    where: { id: clipId, userId: user.id, sceneId },
    include: {
      scene: { select: { videoId: true, video: { select: { pipeline: true } } } },
    },
  })
  if (!clip || !clip.scene) {
    return { ok: false, code: "NOT_FOUND" }
  }

  requirePipeline(clip.scene.video, "ai_muse")
  const videoId = clip.scene.videoId

  const busyJob = await prisma.studioJob.findFirst({
    where: {
      videoId,
      userId: user.id,
      status: { in: ["queued", "running"] },
    },
    select: { id: true },
  })
  if (busyJob) {
    return { ok: false, code: "BUSY" }
  }

  await prisma.$transaction(async (tx) => {
    await tx.studioScene.update({
      where: { id: sceneId },
      data: { selectedClipId: clipId },
    })
    await tx.studioVideo.update({
      where: { id: videoId },
      data: { updatedAt: new Date() },
    })
  })

  revalidatePath(`/youtube/videos/${videoId}`)
  return { ok: true }
}

/**
 * Gán hoặc xóa tài khoản Muse cho video.
 */
export async function setVideoMuseAccount(
  videoId: string,
  accountId: string | null
): Promise<SetVideoMuseAccountResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  if (!videoId || typeof videoId !== "string") {
    return { ok: false, code: "NOT_FOUND" }
  }

  const video = await prisma.studioVideo.findFirst({
    where: { id: videoId, userId: user.id },
    select: { id: true, pipeline: true },
  })
  if (!video) {
    return { ok: false, code: "NOT_FOUND" }
  }
  requirePipeline(video, "ai_muse")

  if (accountId !== null) {
    if (typeof accountId !== "string") {
      return { ok: false, code: "INVALID_ACCOUNT" }
    }
    const acc = await prisma.studioMuseAccount.findFirst({
      where: { id: accountId, userId: user.id },
      select: { id: true },
    })
    if (!acc) {
      return { ok: false, code: "INVALID_ACCOUNT" }
    }
  }

  const busyJob = await prisma.studioJob.findFirst({
    where: {
      videoId: video.id,
      userId: user.id,
      status: { in: ["queued", "running"] },
    },
    select: { id: true },
  })
  if (busyJob) {
    return { ok: false, code: "BUSY" }
  }

  await prisma.studioVideo.update({
    where: { id: videoId },
    data: { museAccountId: accountId },
  })

  revalidatePath(`/youtube/videos/${videoId}`)
  return { ok: true }
}
