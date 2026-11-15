"use server"

import { revalidatePath } from "next/cache"
import { getSelectedScriptwriterAi } from "@/modules/api-keys/api-keys-repo"
import { prisma } from "@/server/db"
import { getStudioUser } from "../access"
import { enqueueJob } from "../jobs"
import { SCRIPT_PROMPT_MAX_CHARS } from "../script-prompt"
import { requirePipeline } from "../videos"

export type RegenerateScriptResult =
  | { ok: true; jobId: string }
  | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" | "WRONG_PIPELINE" | "NO_AI_KEY" | "BUSY" | "INVALID" }

/**
 * Tạo lại kịch bản từ ý tưởng/kịch bản gốc. Job philo_script giữ ngữ nghĩa sẵn có:
 * SCRIPT_TEXT_CHANGED với kịch bản dán sẵn, xóa audio mọi cảnh và ảnh của cảnh bị bỏ.
 */
export async function regeneratePhiloScriptAction(videoId: string, prompt?: string): Promise<RegenerateScriptResult> {
  const user = await getStudioUser()
  if (!user) return { ok: false, code: "FORBIDDEN" }
  if (!videoId || typeof videoId !== "string") return { ok: false, code: "NOT_FOUND" }

  if (
    prompt !== undefined &&
    (typeof prompt !== "string" || prompt.trim() === "" || prompt.length > SCRIPT_PROMPT_MAX_CHARS)
  ) {
    return { ok: false, code: "INVALID" }
  }

  const video = await prisma.studioVideo.findFirst({ where: { id: videoId, userId: user.id } })
  if (!video) return { ok: false, code: "NOT_FOUND" }
  try {
    requirePipeline(video, "philosophy")
  } catch {
    return { ok: false, code: "WRONG_PIPELINE" }
  }

  const selection = await getSelectedScriptwriterAi(user.id)
  if (!selection?.provider.hasKey) return { ok: false, code: "NO_AI_KEY" }

  try {
    const { id } = await enqueueJob(prisma, {
      userId: user.id,
      type: "philo_script",
      videoId: video.id,
      payload: { task: "philo_generate", ...(prompt ? { prompt } : {}) },
      videoUpdate: {
        allowedStatuses: ["draft", "awaiting_review", "editing", "failed"],
        targetStatus: "writing_script",
      },
    })
    revalidatePath(`/youtube/videos/${video.id}`)
    return { ok: true, jobId: id }
  } catch (err) {
    if (err instanceof Error && (err.message === "VIDEO_BUSY_OR_INVALID" || err.message === "JOB_ALREADY_EXISTS")) {
      return { ok: false, code: "BUSY" }
    }
    throw err
  }
}
