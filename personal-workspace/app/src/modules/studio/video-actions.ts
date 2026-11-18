"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import { getSelectedScriptwriterAi } from "@/modules/api-keys/api-keys-repo"
import { getStudioUser } from "@/modules/studio/access"
import { enqueueJob } from "@/modules/studio/jobs"
import {
  createVideo,
  deleteVideo,
  isValidVideoSource,
} from "@/modules/studio/videos"
import { SCRIPT_PROMPT_MAX_CHARS } from "@/modules/studio/script-prompt"
import { PIPELINES, type PipelineId } from "@/modules/studio/pipelines"
import { prisma } from "@/server/db"

export type CreateVideoActionResult = {
  ok: false
  code: "FORBIDDEN" | "INVALID" | "NO_AI_KEY"
}

export type CreateVideoActionInput = {
  pipeline?: string
  voiceId?: string
  voiceSpeed?: number
  idea: string
  style: string
  aspect: string
  language: string
  characterIds?: string[]
  settingIds?: string[]
  targetSeconds?: number | null
  sourceKind?: "idea" | "script"
  museAccountId?: string | null
  /** Prompt tạo kịch bản đã duyệt ở form, bắt buộc cho cả hai pipeline (Philosophy: system và user nối bằng dấu phân cách). */
  scriptPrompt?: string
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

  const pipeline = (input.pipeline ?? "ai_muse") as PipelineId
  if (!PIPELINES.some((p) => p.id === pipeline && p.enabled)) {
    return { ok: false, code: "INVALID" }
  }
  const isPhilo = pipeline === "philosophy"
  if (
    isPhilo &&
    ((input.voiceId !== undefined && typeof input.voiceId !== "string") ||
      (input.voiceSpeed !== undefined &&
        !(Number.isFinite(input.voiceSpeed) && input.voiceSpeed > 0)))
  ) {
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

  if (
    typeof input.scriptPrompt !== "string" ||
    input.scriptPrompt.trim() === "" ||
    input.scriptPrompt.length > SCRIPT_PROMPT_MAX_CHARS
  ) {
    return { ok: false, code: "INVALID" }
  }
  const scriptPrompt = input.scriptPrompt

  // Cast phải thuộc thư viện của người dùng (prompt chỉ chứa mục đã chọn).
  const castIds = [...(input.characterIds ?? []), ...(input.settingIds ?? [])]
  if (castIds.length > 0) {
    if (!castIds.every((id) => typeof id === "string" && id)) {
      return { ok: false, code: "INVALID" }
    }
    const owned = await prisma.studioLibraryItem.count({
      where: { userId: user.id, id: { in: castIds } },
    })
    if (owned !== new Set(castIds).size) {
      return { ok: false, code: "INVALID" }
    }
  }

  // Giọng phải đúng ngôn ngữ thoại (CIT chỉ chạy một model một lúc).
  const wantedVoice = input.voiceId?.trim()
  if (isPhilo && wantedVoice) {
    const preference = await prisma.studioVoicePreference.findUnique({ where: { userId: user.id }, select: { enabledVoiceIds: true, enabledVoiceEngines: true } })
    if (!preference?.enabledVoiceIds.includes(wantedVoice)) return { ok: false, code: "INVALID" }
    const voice = await prisma.studioVoice.findUnique({
      where: { id: wantedVoice },
      select: { language: true, engine: true },
    })
    if (voice && voice.language !== input.language) return { ok: false, code: "INVALID" }
    if (!voice || !preference.enabledVoiceEngines.includes(voice.engine)) return { ok: false, code: "INVALID" }
  }

  const selection = await getSelectedScriptwriterAi(user.id)

  if (!selection?.provider.hasKey) {
    return { ok: false, code: "NO_AI_KEY" }
  }

  const video = await createVideo(prisma, user.id, {
    pipeline,
    voiceId: input.voiceId?.trim() || undefined,
    voiceSpeed: input.voiceSpeed,
    idea: trimmedIdea,
    style: trimmedStyle,
    aspect: input.aspect as "16:9" | "9:16",
    language: input.language as "vi" | "en",
    characterIds: input.characterIds,
    settingIds: input.settingIds,
    targetSeconds,
    sourceKind,
    museAccountId: isPhilo ? null : resolvedMuseAccountId,
  })

  try {
    await enqueueJob(prisma, {
      userId: user.id,
      type: isPhilo ? "philo_script" : "ai_script",
      videoId: video.id,
      payload: isPhilo ? { task: "philo_generate", prompt: scriptPrompt } : { prompt: scriptPrompt },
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
