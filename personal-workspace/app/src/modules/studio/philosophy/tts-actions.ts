"use server"

import { revalidatePath } from "next/cache"
import type { PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { getStudioUser } from "../access"
import { enqueueJob } from "../jobs"
import { museVoiceText } from "../muse/voice-text"
import { withVideoLock } from "../video-lock"
import { isSceneAudioFresh } from "./audio-hash"

export type TtsActionResult =
  | { ok: true; jobId: string; sceneCount: number }
  | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" | "WRONG_PIPELINE" | "NO_VOICE" | "VOICE_LANGUAGE_MISMATCH" | "INVALID" | "NOTHING_TO_DO" | "BUSY" }

/** Bấm "Đọc giọng": không truyền sceneIds thì đọc các cảnh chưa có audio hoặc audio đã cũ. */
export async function requestTtsAction(
  videoId: string,
  sceneIds?: string[]
): Promise<TtsActionResult> {
  const user = await getStudioUser()
  if (!user) return { ok: false, code: "FORBIDDEN" }
  if (!videoId || typeof videoId !== "string") return { ok: false, code: "NOT_FOUND" }
  if (sceneIds !== undefined && (!Array.isArray(sceneIds) || sceneIds.some((x) => typeof x !== "string"))) {
    return { ok: false, code: "INVALID" }
  }

  const res = await withVideoLock(prisma, videoId, async (tx): Promise<TtsActionResult> => {
    const video = await tx.studioVideo.findFirst({ where: { id: videoId, userId: user.id } })
    if (!video) return { ok: false, code: "NOT_FOUND" }
    const isPhilo = video.pipeline === "philosophy"
    const isMuseVoiceMerge = video.pipeline === "ai_muse" && Boolean(video.museVoiceMerge)
    if (!isPhilo && !isMuseVoiceMerge) {
      return { ok: false, code: "WRONG_PIPELINE" }
    }
    if (!video.voiceId) return { ok: false, code: "NO_VOICE" }
    const voice = await tx.studioVoice.findUnique({ where: { id: video.voiceId }, select: { language: true } })
    if (!voice) return { ok: false, code: "NO_VOICE" }
    if (voice.language !== video.language) return { ok: false, code: "VOICE_LANGUAGE_MISMATCH" }

    const scenes = await tx.studioScene.findMany({ where: { videoId: video.id } })
    const isFresh = (s: typeof scenes[number]) => {
      if (video.pipeline === "ai_muse") {
        const text = museVoiceText(s.dialogue)
        if (!text) return true
        return isSceneAudioFresh(
          { narration: text, audioAssetId: s.audioAssetId, audioTextHash: s.audioTextHash },
          video
        )
      }
      return isSceneAudioFresh(s, video)
    }

    let picked: string[]
    if (sceneIds) {
      const own = new Set(scenes.map((s) => s.id))
      if (sceneIds.length === 0 || !sceneIds.every((id) => own.has(id))) return { ok: false, code: "INVALID" }
      picked = [...new Set(sceneIds)]
    } else {
      picked = scenes.filter((s) => !isFresh(s)).map((s) => s.id)
    }
    if (picked.length === 0) return { ok: false, code: "NOTHING_TO_DO" }

    try {
      const { id } = await enqueueJob(tx as unknown as PrismaClient, {
        userId: user.id,
        type: "philo_tts",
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
