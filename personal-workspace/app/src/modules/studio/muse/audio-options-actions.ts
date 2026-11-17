"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { prisma } from "@/server/db"
import { requireStudioUser } from "../access"
import { withVideoLock } from "../video-lock"
import { applyAudioOptions, type AudioOptionsPatch, type AudioOptionsState } from "./audio-options"

const patchSchema = z.object({
  noVoice: z.boolean().optional(),
  subtitles: z.boolean().optional(),
  voiceMerge: z.boolean().optional(),
})

export type SetMuseAudioOptionsResult =
  | { ok: true; data: AudioOptionsState }
  | {
      ok: false
      code:
        | "INVALID_INPUT"
        | "FORBIDDEN"
        | "NOT_FOUND"
        | "BUSY"
        | "VOICE_MERGE_NEEDS_NO_VOICE"
    }

export async function setMuseAudioOptions(
  videoId: string,
  patch: AudioOptionsPatch
): Promise<SetMuseAudioOptionsResult> {
  if (!videoId || typeof videoId !== "string") {
    return { ok: false, code: "INVALID_INPUT" }
  }

  const parseResult = patchSchema.safeParse(patch)
  if (!parseResult.success) {
    return { ok: false, code: "INVALID_INPUT" }
  }
  const validatedPatch = parseResult.data

  const user = await requireStudioUser()

  const result = await withVideoLock(prisma, videoId, async (tx) => {
    const video = await tx.studioVideo.findFirst({
      where: { id: videoId, userId: user.id },
      select: {
        id: true,
        pipeline: true,
        status: true,
        museNoVoice: true,
        museSubtitles: true,
        museVoiceMerge: true,
      },
    })
    if (!video) {
      return { ok: false, code: "NOT_FOUND" } as const
    }
    if (video.pipeline !== "ai_muse") {
      return { ok: false, code: "FORBIDDEN" } as const
    }

    if (video.status === "generating_clips") {
      return { ok: false, code: "BUSY" } as const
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

    const busyRender = await tx.studioDemoRender.findFirst({
      where: {
        videoId: video.id,
        userId: user.id,
        status: { in: ["queued", "rendering"] },
      },
      select: { id: true },
    })
    if (busyRender) {
      return { ok: false, code: "BUSY" } as const
    }

    const applied = applyAudioOptions(
      {
        noVoice: video.museNoVoice,
        subtitles: video.museSubtitles,
        voiceMerge: video.museVoiceMerge,
      },
      validatedPatch
    )
    if (!applied.ok) {
      return { ok: false, code: applied.code } as const
    }

    await tx.studioVideo.update({
      where: { id: video.id },
      data: {
        museNoVoice: applied.next.noVoice,
        museSubtitles: applied.next.subtitles,
        museVoiceMerge: applied.next.voiceMerge,
      },
    })

    return { ok: true, data: applied.next } as const
  })

  if (!result.ok) {
    return result
  }

  revalidatePath(`/youtube/videos/${videoId}`)
  revalidatePath("/youtube")
  return result
}
