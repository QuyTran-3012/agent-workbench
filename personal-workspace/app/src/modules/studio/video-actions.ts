"use server"

import { redirect } from "next/navigation"

import { getStudioUser } from "@/modules/studio/access"
import { enqueueJob } from "@/modules/studio/jobs"
import { createVideo } from "@/modules/studio/videos"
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

  if (trimmedIdea.length < 1 || trimmedIdea.length > 4000) {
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
  })

  await prisma.studioVideo.update({
    where: { id: video.id },
    data: { status: "writing_script" },
  })

  await enqueueJob(prisma, {
    userId: user.id,
    type: "ai_script",
    videoId: video.id,
  })

  redirect(`/youtube/videos/${video.id}`)
}
