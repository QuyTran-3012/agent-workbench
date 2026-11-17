import { z } from "zod"
import { Prisma } from "@/generated/prisma/client"
import { AiError, chatCompletion, type ChatMessage } from "../ai-client"
import { getAiCredentials } from "../ai-settings"
import { deleteAssetFileAndRecord } from "../assets"
import type { ScriptJobContext } from "../script-job"
import { getScriptPrompts } from "../script-prompt-store"
import { withVideoLock } from "../video-lock"
import { buildPhiloScriptMessages, philoMessagesFromPromptText } from "./prompt"
import {
  AiPhiloScriptSchema,
  normalizeForMatch,
  safePixabayMusicUrl,
  type AiPhiloScript,
  type PhiloMeta,
} from "./script-schema"

async function markDraft(ctx: ScriptJobContext, videoId: string) {
  await ctx.db.studioVideo.updateMany({
    where: { id: videoId, executionToken: ctx.executionToken },
    data: { status: "draft" },
  })
}

/** Job philo_script: AI chia kịch bản triết lý thành cảnh, ghi đè cảnh theo vị trí. */
export async function runPhiloScriptJob(
  ctx: ScriptJobContext,
  fetchImpl: typeof fetch = fetch
): Promise<{ sceneCount: number; attempts: number }> {
  const videoId = ctx.job.videoId
  if (!videoId) throw new AiError("INVALID_JOB", "Job không có videoId")
  if (!ctx.executionToken) throw new AiError("INVALID_JOB", "Bắt buộc có executionToken")
  if (await ctx.cancelled()) throw new AiError("CANCELLED", "Tác vụ đã bị người dùng hủy")

  const video = await ctx.db.studioVideo.findFirst({
    where: { id: videoId, userId: ctx.job.userId },
  })
  if (!video) throw new AiError("VIDEO_NOT_FOUND", `Không tìm thấy video ${videoId}`)

  const cred = await getAiCredentials(ctx.job.userId)
  if (!cred) {
    await markDraft(ctx, video.id)
    throw new AiError(
      "NO_AI_KEY",
      "Chưa chọn hoặc cấu hình API Provider cho YouTube Scriptwriter. Vui lòng truy cập Cài đặt > Khóa API & Nhà cung cấp (/settings/api-keys)."
    )
  }

  const sourceKind = video.sourceKind === "script" ? "script" : "idea"
  // Prompt người dùng đã xem/sửa (payload.prompt) được tách lại system/user theo dấu phân cách; thiếu thì dựng theo ngôn ngữ video.
  const savedPrompt = (ctx.job.payload as { prompt?: unknown } | null | undefined)?.prompt
  const baseMessages: ChatMessage[] =
    typeof savedPrompt === "string" && savedPrompt.trim()
      ? philoMessagesFromPromptText(savedPrompt)
      : buildPhiloScriptMessages(
          {
            idea: video.idea,
            sourceKind,
            targetSeconds: null,
            language: video.language === "en" ? "en" : "vi",
            aspect: video.aspect === "16:9" ? "16:9" : "9:16",
          },
          (await getScriptPrompts(ctx.db)).philoSystem
        )
  const responseFormat = {
    name: "philo_script",
    schema: z.toJSONSchema(AiPhiloScriptSchema) as Record<string, unknown>,
  }

  let script: AiPhiloScript | null = null
  let attempts = 0
  let messages: ChatMessage[] = baseMessages
  let rawContent = ""
  for (let i = 1; i <= 2 && !script; i++) {
    attempts = i
    if (await ctx.cancelled()) throw new AiError("CANCELLED", "Tác vụ đã bị người dùng hủy")
    await ctx.log(`Gửi yêu cầu tạo kịch bản triết lý tới AI (lần ${i})...`)
    let content: string
    try {
      content = (await chatCompletion(cred, messages, fetchImpl, { responseFormat })).content
    } catch (err) {
      await markDraft(ctx, video.id)
      throw err
    }
    let problem: string
    try {
      rawContent = content
      const parsed = AiPhiloScriptSchema.safeParse(JSON.parse(content))
      if (parsed.success) {
        script = parsed.data
        break
      }
      problem = parsed.error.message
    } catch {
      problem = "Không phải JSON hợp lệ."
    }
    messages = [
      ...baseMessages,
      { role: "assistant", content },
      {
        role: "user",
        content: `Kết quả chưa đúng schema. Lỗi: ${problem}\nHãy trả lại duy nhất một JSON object đúng schema.`,
      },
    ]
  }
  if (!script) {
    await markDraft(ctx, video.id)
    throw new AiError("AI_BAD_JSON", "AI không trả về JSON kịch bản hợp lệ sau 2 lần thử")
  }

  if (
    sourceKind === "script" &&
    normalizeForMatch(script.scenes.map((s) => s.narration).join("")) !==
      normalizeForMatch(video.idea)
  ) {
    await markDraft(ctx, video.id)
    throw new AiError("SCRIPT_TEXT_CHANGED", "AI đã thay đổi lời của kịch bản gốc")
  }

  if (await ctx.cancelled()) throw new AiError("CANCELLED", "Tác vụ đã bị người dùng hủy")

  const final = script
  const meta: PhiloMeta = { title: final.title, tiktok: final.tiktok, music: final.music?.map((m) => ({ ...m, url: safePixabayMusicUrl(m.url) })), rawOutput: rawContent.slice(0, 60000) }
  const result = await withVideoLock(ctx.db, video.id, async (tx) => {
    const job = await tx.studioJob.findUnique({
      where: { id: ctx.job.id },
      select: { executionToken: true, status: true, cancelRequested: true },
    })
    if (!job) throw new AiError("INVALID_JOB", "Job không tồn tại")
    if (job.cancelRequested || job.status === "cancelled") {
      throw new AiError("CANCELLED", "Job đã bị người dùng hủy")
    }
    const vid = await tx.studioVideo.findUnique({
      where: { id: video.id },
      select: { executionToken: true },
    })
    if (
      job.executionToken !== ctx.executionToken ||
      !vid ||
      vid.executionToken !== ctx.executionToken
    ) {
      throw new AiError("STALE_EXECUTION", "Execution token đã cũ")
    }

    const existing = await tx.studioScene.findMany({
      where: { videoId: video.id },
      orderBy: { position: "asc" },
    })
    // Audio của mọi cảnh hết hạn; ảnh chỉ mất khi cảnh bị bỏ.
    const staleAssetIds: string[] = []
    for (const sc of existing) {
      if (sc.audioAssetId) staleAssetIds.push(sc.audioAssetId)
      if (sc.position >= final.scenes.length && sc.imageAssetId) {
        staleAssetIds.push(sc.imageAssetId)
      }
    }
    await tx.studioScene.deleteMany({
      where: { videoId: video.id, position: { gte: final.scenes.length } },
    })

    const byPosition = new Map(existing.map((s) => [s.position, s]))
    for (const [position, sc] of final.scenes.entries()) {
      const data = {
        name: sc.name,
        narration: sc.narration,
        visual: sc.visual,
        action: sc.visual,
        dialogue: [] as Prisma.InputJsonValue,
        motion: sc.motion as Prisma.InputJsonValue,
        quotes: sc.quotes as Prisma.InputJsonValue,
        tailFrames: null,
        audioAssetId: null,
        audioDurationMs: null,
        audioCues: Prisma.DbNull,
        audioTextHash: null,
        needsFix: false,
      }
      const old = byPosition.get(position)
      if (old) {
        await tx.studioScene.update({ where: { id: old.id }, data })
      } else {
        await tx.studioScene.create({ data: { ...data, videoId: video.id, position } })
      }
    }

    const updated = await tx.studioVideo.updateMany({
      where: { id: video.id, executionToken: ctx.executionToken },
      data: {
        name: final.title,
        status: "editing", // chờ người dùng bấm Done mới sang awaiting_review
        scriptIssues: Prisma.DbNull,
        philoMeta: meta as unknown as Prisma.InputJsonValue,
      },
    })
    if (updated.count === 0) throw new AiError("STALE_EXECUTION", "Video đã bị thay đổi")
    return staleAssetIds
  })
  if (!Array.isArray(result)) throw new AiError("VIDEO_BUSY", "Video đang bận, thử lại sau")

  // Xóa file sau khi transaction commit để rollback không làm mất file.
  for (const id of result) await deleteAssetFileAndRecord(ctx.job.userId, id)

  await ctx.log(`Đã tạo ${final.scenes.length} cảnh cho video ${video.id}`)
  return { sceneCount: final.scenes.length, attempts }
}
