"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import { getStudioUser } from "@/modules/studio/access"
import { enqueueJob } from "@/modules/studio/jobs"
import {
  createVideo,
  deleteVideo,
  isValidVideoSource,
} from "@/modules/studio/videos"
import { prisma } from "@/server/db"

export type CreateVideoActionResult = {
  ok: false
  code: "FORBIDDEN" | "INVALID" | "NO_AI_KEY"
}

export type CreateVideoActionInput = {
  idea: string
  style: string
  aspect: string
  language: string
  characterIds?: string[]
  settingIds?: string[]
  targetSeconds?: number | null
  sourceKind?: "idea" | "script"
  museAccountId?: string | null
}

export async function createVideoAction(
  input: CreateVideoActionInput
): Promise<CreateVideoActionResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  if (!input || typeof input !== "object") {
    return { ok: false, code: "INVALID" }
  }

  if (typeof input.idea !== "string" || typeof input.style !== "string") {
    return { ok: false, code: "INVALID" }
  }

  const trimmedIdea = input.idea.trim()
  const trimmedStyle = input.style.trim()
  const sourceKind = input.sourceKind === "script" ? "script" : "idea"
  const targetSeconds = input.targetSeconds ?? null

  if (!isValidVideoSource(trimmedIdea, sourceKind, targetSeconds)) {
    return { ok: false, code: "INVALID" }
  }

  if (trimmedStyle.length > 500) {
    return { ok: false, code: "INVALID" }
  }

  if (input.aspect !== "16:9" && input.aspect !== "9:16") {
    return { ok: false, code: "INVALID" }
  }

  if (input.language !== "vi" && input.language !== "en") {
    return { ok: false, code: "INVALID" }
  }

  let resolvedMuseAccountId: string | null | undefined = undefined
  if (input.museAccountId !== undefined && input.museAccountId !== null) {
    const trimmedAccount = input.museAccountId.trim()
    if (trimmedAccount !== "") {
      const acc = await prisma.studioMuseAccount.findFirst({
        where: { id: trimmedAccount, userId: user.id },
        select: { id: true },
      })
      if (!acc) {
        return { ok: false, code: "INVALID" }
      }
      resolvedMuseAccountId = acc.id
    } else {
      resolvedMuseAccountId = null
    }
  }

  const settings = await prisma.studioAiSettings.findUnique({
    where: { userId: user.id },
    select: { apiKeyEnc: true },
  })

  if (!settings || !settings.apiKeyEnc) {
    return { ok: false, code: "NO_AI_KEY" }
  }

  const video = await createVideo(prisma, user.id, {
    idea: trimmedIdea,
    style: trimmedStyle,
    aspect: input.aspect,
    language: input.language,
    characterIds: input.characterIds,
    settingIds: input.settingIds,
    targetSeconds,
    sourceKind,
    museAccountId: resolvedMuseAccountId,
  })

  try {
    await enqueueJob(prisma, {
      userId: user.id,
      type: "ai_script",
      videoId: video.id,
      videoUpdate: {
        allowedStatuses: ["draft"],
        targetStatus: "writing_script",
      },
    })
  } catch (err) {
    // Rollback / dọn dẹp nếu enqueue pg-boss thất bại
    await prisma.studioVideo.deleteMany({
      where: { id: video.id, userId: user.id },
    }).catch(() => {})
    throw err
  }

  redirect(`/youtube/videos/${video.id}`)
}

export async function deleteVideoAction(
  id: string
): Promise<{ ok: true } | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" | "BUSY" }> {
  const user = await getStudioUser()
  if (!user) return { ok: false, code: "FORBIDDEN" }
  if (typeof id !== "string" || !id) return { ok: false, code: "NOT_FOUND" }
  const res = await deleteVideo(prisma, user.id, id)
  if (!res.ok) return res
  revalidatePath("/youtube")
  return { ok: true }
}
