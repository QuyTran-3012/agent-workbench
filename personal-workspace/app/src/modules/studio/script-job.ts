import { Prisma, type PrismaClient } from "@/generated/prisma/client"
import {
  AiError,
  buildScriptMessages,
  chatCompletion,
  extractJson,
  listModels,
  type ChatMessage,
} from "./ai-client"
import { getAiCredentials } from "./ai-settings"
import {
  AiScriptSchema,
  validateDialogue,
  type AiScript,
  type DialogueLine,
} from "./script-schema"

export type ScriptJobContext = {
  db: PrismaClient
  job: {
    id: string
    userId: string
    videoId: string | null
    payload?: unknown
  }
  log(msg: string): Promise<void>
  cancelled(): Promise<boolean>
}

export type ScriptIssue = {
  scene: number
  unknown?: string[]
  dialogue?: number
  reason?: string
  total?: number
  target?: number
}

export type RunScriptJobResult = {
  scenes: number
  usage?: { prompt_tokens: number; completion_tokens: number }
  attempts: number
}

/**
 * Xử lý job ai_script: gọi AI để sinh kịch bản phân cảnh cho video.
 */
export async function runScriptJob(
  ctx: ScriptJobContext,
  fetchImpl: typeof fetch = fetch
): Promise<RunScriptJobResult> {
  const videoId = ctx.job.videoId
  if (!videoId) {
    throw new AiError("INVALID_JOB", "Job không có videoId")
  }

  const video = await ctx.db.studioVideo.findFirst({
    where: {
      id: videoId,
      userId: ctx.job.userId,
    },
  })

  if (!video) {
    throw new AiError("VIDEO_NOT_FOUND", `Không tìm thấy video ${videoId}`)
  }

  const cred = await getAiCredentials(ctx.job.userId)
  if (!cred) {
    await ctx.db.studioVideo.update({
      where: { id: video.id },
      data: { status: "draft" },
    })
    throw new AiError(
      "NO_AI_KEY",
      "Chưa chọn hoặc cấu hình API Provider cho YouTube Scriptwriter. Vui lòng truy cập Cài đặt > Khóa API & Nhà cung cấp (/settings/api-keys) để chọn hoặc thêm provider AI."
    )
  }

  const library = await ctx.db.studioLibraryItem.findMany({
    where: { userId: ctx.job.userId },
  })

  await ctx.log(`Bắt đầu tạo kịch bản cho video ${video.id} (model: ${cred.model})`)

  const baseMessages = buildScriptMessages(
    {
      idea: video.idea,
      style: video.style,
      aspect: video.aspect,
      language: video.language,
      characterIds: video.characterIds ?? [],
      settingIds: video.settingIds ?? [],
      targetSeconds: video.targetSeconds,
      sourceKind: video.sourceKind,
    },
    library
  )

  let attempts = 1
  let totalUsage: { prompt_tokens: number; completion_tokens: number } | undefined
  let parsedScript: AiScript | null = null

  // Lần 1: Gửi yêu cầu ban đầu
  await ctx.log("Gửi yêu cầu tạo kịch bản tới AI (lần 1)...")
  let res1: { content: string; usage?: { prompt_tokens: number; completion_tokens: number } }
  try {
    res1 = await chatCompletion(cred, baseMessages, fetchImpl)
  } catch (err) {
    await ctx.db.studioVideo.update({
      where: { id: video.id },
      data: { status: "draft" },
    })
    throw err
  }

  if (res1.usage) {
    totalUsage = { ...res1.usage }
  }

  try {
    const rawJson = extractJson(res1.content)
    const parseRes = AiScriptSchema.safeParse(rawJson)
    if (parseRes.success) {
      parsedScript = parseRes.data
    }
  } catch {
    parsedScript = null
  }

  // Nếu lần 1 không hợp lệ, thử lại đúng 1 lần (lần 2)
  if (!parsedScript) {
    attempts = 2
    await ctx.log("Kết quả lần 1 không đúng định dạng schema, thử lại lần 2...")

    const retryMessages: ChatMessage[] = [
      ...baseMessages,
      { role: "assistant", content: res1.content },
      {
        role: "user",
        content:
          "Dữ liệu trả về chưa đúng định dạng JSON hoặc không khớp schema AiScript ({ scenes: [...] }). Vui lòng CHỈ trả về duy nhất một JSON object hợp lệ khớp cấu trúc { \"scenes\": [ { \"action\": string, \"characters\": string[], \"setting\": string | null, \"duration\": 5 | 10 | 15, \"dialogue\": [ { \"speaker\": string, \"text\": string, \"start\": number, \"end\": number } ] } ] }. Chú ý: duration chỉ được là 5, 10 hoặc 15; tối đa 2 câu thoại mỗi cảnh, mỗi câu ≤ 200 ký tự.",
      },
    ]

    let res2: { content: string; usage?: { prompt_tokens: number; completion_tokens: number } }
    try {
      res2 = await chatCompletion(cred, retryMessages, fetchImpl)
    } catch (err) {
      await ctx.db.studioVideo.update({
        where: { id: video.id },
        data: { status: "draft" },
      })
      throw err
    }

    if (res2.usage) {
      if (totalUsage) {
        totalUsage.prompt_tokens += res2.usage.prompt_tokens
        totalUsage.completion_tokens += res2.usage.completion_tokens
      } else {
        totalUsage = { ...res2.usage }
      }
    }

    try {
      const rawJson2 = extractJson(res2.content)
      const parseRes2 = AiScriptSchema.safeParse(rawJson2)
      if (parseRes2.success) {
        parsedScript = parseRes2.data
      }
    } catch {
      parsedScript = null
    }

    if (!parsedScript) {
      await ctx.db.studioVideo.update({
        where: { id: video.id },
        data: { status: "draft" },
      })
      throw new AiError("AI_BAD_JSON", "AI không trả về JSON kịch bản hợp lệ sau 2 lần thử")
    }
  }

  // Xử lý dữ liệu kịch bản hợp lệ
  const charMap = new Map<string, string>()
  const settingMap = new Map<string, string>()

  for (const item of library) {
    if (item.kind === "character") {
      charMap.set(item.slug, item.id)
    } else if (item.kind === "setting") {
      settingMap.set(item.slug, item.id)
    }
  }

  const issues: ScriptIssue[] = []
  const scenesToCreate: Array<{
    position: number
    duration: number
    action: string
    characterIds: string[]
    settingId: string | null
    dialogue: DialogueLine[]
  }> = []

  for (let i = 0; i < parsedScript.scenes.length; i++) {
    const rawScene = parsedScript.scenes[i]
    const sceneNumber = i + 1
    const unknownSlugs: string[] = []

    // Ánh xạ nhân vật
    const validCharIds: string[] = []
    for (const charSlug of rawScene.characters) {
      const charId = charMap.get(charSlug)
      if (charId) {
        if (!validCharIds.includes(charId)) {
          validCharIds.push(charId)
        }
      } else {
        unknownSlugs.push(charSlug)
      }
    }

    // Ánh xạ bối cảnh
    let settingId: string | null = null
    if (rawScene.setting !== null) {
      const sId = settingMap.get(rawScene.setting)
      if (sId) {
        settingId = sId
      } else {
        unknownSlugs.push(rawScene.setting)
      }
    }

    if (unknownSlugs.length > 0) {
      issues.push({ scene: sceneNumber, unknown: unknownSlugs })
    }

    // Kiểm tra và lọc lời thoại
    const validDialogues: DialogueLine[] = []
    for (let dIndex = 0; dIndex < rawScene.dialogue.length; dIndex++) {
      const line = rawScene.dialogue[dIndex]
      if (line.text.length > 200) {
        issues.push({
          scene: sceneNumber,
          dialogue: dIndex,
          reason: "TOO_LONG",
        })
        continue
      }
      if (validDialogues.length >= 2) {
        issues.push({
          scene: sceneNumber,
          dialogue: dIndex,
          reason: "TOO_MANY",
        })
        continue
      }
      const check = validateDialogue(
        [...validDialogues, line],
        rawScene.duration ?? 10
      )
      if (!check.ok) {
        issues.push({
          scene: sceneNumber,
          dialogue: dIndex,
          reason: check.reason,
        })
      } else {
        validDialogues.push(line)
      }
    }

    scenesToCreate.push({
      position: i,
      duration: rawScene.duration ?? 10,
      action: rawScene.action,
      characterIds: validCharIds,
      settingId,
      dialogue: validDialogues,
    })
  }

  // Kiểm tra tổng thời lượng so với mục tiêu
  const totalDuration = scenesToCreate.reduce((acc, s) => acc + s.duration, 0)
  if (
    video.targetSeconds !== null &&
    video.targetSeconds !== undefined &&
    Math.abs(totalDuration - video.targetSeconds) > 5
  ) {
    issues.push({
      scene: 0,
      reason: "TOTAL_DURATION",
      total: totalDuration,
      target: video.targetSeconds,
    })
  }

  // Thực hiện ghi database trong một transaction nguyên tử
  await ctx.db.$transaction(async (tx) => {
    await tx.studioScene.deleteMany({
      where: { videoId: video.id },
    })

    for (const sc of scenesToCreate) {
      await tx.studioScene.create({
        data: {
          videoId: video.id,
          position: sc.position,
          duration: sc.duration,
          action: sc.action,
          characterIds: sc.characterIds,
          settingId: sc.settingId,
          dialogue: sc.dialogue,
        },
      })
    }

    await tx.studioVideo.update({
      where: { id: video.id },
      data: {
        status: "awaiting_review",
        scriptIssues:
          issues.length > 0
            ? (issues as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
      },
    })
  })

  await ctx.log(`Đã tạo thành công ${scenesToCreate.length} phân cảnh cho video ${video.id}`)

  return {
    scenes: parsedScript.scenes.length,
    ...(totalUsage ? { usage: totalUsage } : {}),
    attempts,
  }
}

export type RunAiCheckJobResult = {
  modelFound: boolean
  models: number
}

/**
 * Xử lý job ai_check: kiểm tra kết nối AI và tìm model chỉ định.
 */
export async function runAiCheckJob(
  ctx: ScriptJobContext,
  fetchImpl: typeof fetch = fetch
): Promise<RunAiCheckJobResult> {
  const cred = await getAiCredentials(ctx.job.userId)
  if (!cred) {
    throw new AiError(
      "NO_AI_KEY",
      "Chưa chọn hoặc cấu hình API Provider cho YouTube Scriptwriter. Vui lòng truy cập Cài đặt > Khóa API & Nhà cung cấp (/settings/api-keys)."
    )
  }

  await ctx.log(`Kiểm tra kết nối AI tới endpoint với model ${cred.model}...`)

  const models = await listModels(cred, fetchImpl)
  const modelFound = models.includes(cred.model)

  await ctx.log(
    `Kiểm tra hoàn tất: lấy được ${models.length} model từ endpoint. Model "${cred.model}" ${
      modelFound ? "đã được tìm thấy" : "không có trong danh sách"
    }.`
  )

  return {
    modelFound,
    models: models.length,
  }
}
