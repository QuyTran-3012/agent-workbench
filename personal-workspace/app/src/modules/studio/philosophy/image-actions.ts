"use server"

import { revalidatePath } from "next/cache"
import type { PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { getSelectedImageAiCredentials } from "../../api-keys/api-keys-repo"
import { getStudioUser } from "../access"
import { enqueueJob } from "../jobs"
import { requirePipeline } from "../videos"
import { imagePromptsForScenes, isImageStale } from "./image-stale"
import { withVideoLock } from "../video-lock"

export type ImageActionResult =
  | { ok: true; jobId: string; sceneCount: number }
  | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" | "WRONG_PIPELINE" | "NO_IMAGE_MODEL" | "INVALID" | "NOTHING_TO_DO" | "BUSY" }

/** Bấm "Tạo ảnh AI": không truyền sceneIds thì tạo cho các cảnh chưa có ảnh hoặc ảnh tạo bằng style cũ (và có mô tả hình ảnh). */
export async function requestImagesAction(videoId: string, sceneIds?: string[]): Promise<ImageActionResult> {
  const user = await getStudioUser()
  if (!user) return { ok: false, code: "FORBIDDEN" }
  if (!videoId || typeof videoId !== "string") return { ok: false, code: "NOT_FOUND" }
  if (sceneIds !== undefined && (!Array.isArray(sceneIds) || sceneIds.some((x) => typeof x !== "string"))) {
    return { ok: false, code: "INVALID" }
  }
  if (!(await getSelectedImageAiCredentials(user.id))) return { ok: false, code: "NO_IMAGE_MODEL" }

  const res = await withVideoLock(prisma, videoId, async (tx): Promise<ImageActionResult> => {
    const video = await tx.studioVideo.findFirst({ where: { id: videoId, userId: user.id } })
    if (!video) return { ok: false, code: "NOT_FOUND" }
    try {
      requirePipeline(video, "philosophy")
    } catch {
      return { ok: false, code: "WRONG_PIPELINE" }
    }
    const scenes = await tx.studioScene.findMany({ where: { videoId: video.id } })
    const expectedPrompts = await imagePromptsForScenes(tx, video, scenes)
    let picked: string[]
    if (sceneIds) {
      const own = new Set(scenes.map((s) => s.id))
      // [] = chỉ tạo (lại) ảnh cảnh kết.
      if (!sceneIds.every((id) => own.has(id)) || (sceneIds.length === 0 && !video.outroEnabled)) return { ok: false, code: "INVALID" }
      picked = [...new Set(sceneIds)]
    } else {
      picked = scenes
        .filter((s) => s.visual?.trim() && (!s.imageAssetId || isImageStale(s, video.styleId, expectedPrompts.get(s.id))))
        .map((s) => s.id)
    }
    // Video cũ chưa có ảnh cảnh kết: vẫn cho chạy job (không cảnh nào) để tạo riêng ảnh kết.
    if (picked.length === 0 && (video.outroAssetId || !video.outroEnabled)) return { ok: false, code: "NOTHING_TO_DO" }
    try {
      const { id } = await enqueueJob(tx as unknown as PrismaClient, {
        userId: user.id,
        type: "philo_image",
        videoId: video.id,
        payload: { sceneIds: picked },
      })
      return { ok: true, jobId: id, sceneCount: picked.length }
    } catch (err) {
      if (err instanceof Error && err.message === "JOB_ALREADY_EXISTS") return { ok: false, code: "BUSY" }
      throw err
    }
  })
  if (res.ok) revalidatePath(`/youtube/videos/${videoId}`)
  return res
}
