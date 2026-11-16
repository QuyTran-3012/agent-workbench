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
  executionToken?: string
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

async function safelyMarkVideoDraft(
  db: PrismaClient,
  videoId: string,
  executionToken?: string
) {
  if (executionToken) {
    await db.studioVideo.updateMany({
      where: { id: videoId, executionToken },
      data: { status: "draft" },
    })
  } else {
    await db.studioVideo.updateMany({
      where: { id: videoId, status: "writing_script" },
      data: { status: "draft" },
    })
  }
}

/**
 * Xử lý job ai_script: gọi AI để sinh kịch bản phân cảnh cho video.
 */
function readSavedPrompt(payload: unknown): string | null {
  const p = (payload as { prompt?: unknown } | null | undefined)?.prompt
  return typeof p === "string" && p.trim() !== "" ? p : null
}

export async function runScriptJob(
  ctx: ScriptJobContext,
  fetchImpl: typeof fetch = fetch
): Promise<RunScriptJobResult> {
  const videoId = ctx.job.videoId
  if (!videoId) {
    throw new AiError("INVALID_JOB", "Job không có videoId")
  }

  if (!ctx.executionToken) {
    throw new AiError("INVALID_JOB", "Bắt buộc có executionToken cho job phân cảnh AI")
  }

  if (await ctx.cancelled()) {
    throw new AiError("CANCELLED", "Tác vụ đã bị người dùng hủy")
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
    await safelyMarkVideoDraft(ctx.db, video.id, ctx.executionToken)
    throw new AiError(
      "NO_AI_KEY",
      "Chưa chọn hoặc cấu hình API Provider cho YouTube Scriptwriter. Vui lòng truy cập Cài đặt > Khóa API & Nhà cung cấp (/settings/api-keys) để chọn hoặc thêm provider AI."
    )
  }

  const library = await ctx.db.studioLibraryItem.findMany({
    where: { userId: ctx.job.userId },
  })

  await ctx.log(`Bắt đầu tạo kịch bản cho video ${video.id} (model: ${cred.model})`)

  // Prompt đã lưu trong payload job (người dùng duyệt/sửa ở form): gửi đúng nguyên văn, không thêm thư viện hay khóa.
  const savedPrompt = readSavedPrompt(ctx.job.payload)

  const baseMessages: ChatMessage[] = savedPrompt
    ? [{ role: "user", content: savedPrompt }]
    : buildScriptMessages(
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

  if (await ctx.cancelled()) {
    throw new AiError("CANCELLED", "Tác vụ đã bị người dùng hủy")
  }

  // Lần 1: Gửi yêu cầu ban đầu
  await ctx.log("Gửi yêu cầu tạo kịch bản tới AI (lần 1)...")
  let res1: { content: string; usage?: { prompt_tokens: number; completion_tokens: number } }
  try {
    res1 = await chatCompletion(cred, baseMessages, fetchImpl)
  } catch (err) {
    await safelyMarkVideoDraft(ctx.db, video.id, ctx.executionToken)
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
    if (await ctx.cancelled()) {
      throw new AiError("CANCELLED", "Tác vụ đã bị người dùng hủy")
    }

    attempts = 2
    await ctx.log("Kết quả lần 1 không đúng định dạng schema, thử lại lần 2...")

    const retryMessages: ChatMessage[] = [
      ...baseMessages,
      { role: "assistant", content: res1.content },
      {
        role: "user",
        content:
          savedPrompt
            ? "Your previous reply was not valid JSON or did not match the required structure. Reply with ONLY one valid JSON object that follows the OUTPUT structure in the original instructions. Duration must be an integer from 8 to 15 (stored range 5–15); at most two dialogue lines per scene, each at most 200 characters; omit dialogue when nobody speaks."
            : "Dữ liệu trả về chưa đúng định dạng JSON hoặc không khớp schema AiScript ({ scenes: [...] }). Vui lòng CHỈ trả về duy nhất một JSON object hợp lệ khớp cấu trúc { \"scenes\": [ { \"action\": string, \"characters\": string[], \"setting\": string | null, \"duration\": number, \"dialogue\": [ { \"speaker\": string, \"text\": string, \"start\": number, \"end\": number } ] } ] }. Chú ý: duration là số nguyên từ 8 đến 15 (khoảng lưu trữ 5–15); tối đa 2 câu thoại mỗi cảnh, mỗi câu ≤ 200 ký tự.",
      },
    ]

    let res2: { content: string; usage?: { prompt_tokens: number; completion_tokens: number } }
    try {
      res2 = await chatCompletion(cred, retryMessages, fetchImpl)
    } catch (err) {
      await safelyMarkVideoDraft(ctx.db, video.id, ctx.executionToken)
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
      await safelyMarkVideoDraft(ctx.db, video.id, ctx.executionToken)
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
    continuity: string | null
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
      continuity: rawScene.continuity,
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

  if (await ctx.cancelled()) {
    throw new AiError("CANCELLED", "Tác vụ đã bị người dùng hủy")
  }

  // Thực hiện ghi database trong một transaction nguyên tử với Row Locking (SELECT FOR UPDATE)
  await ctx.db.$transaction(async (tx) => {
    // 1. Kiểm tra và khóa StudioJob
    let jobExecutionToken: string | null = null
    let jobCancelRequested = false
    let jobStatus = ""

    if ("$queryRaw" in tx && typeof tx.$queryRaw === "function") {
      const jobRows = await tx.$queryRaw<
        Array<{
          execution_token: string | null
          cancel_requested: boolean
          status: string
        }>
      >`
        SELECT execution_token, cancel_requested, status
        FROM studio_jobs
        WHERE id = ${ctx.job.id}
        FOR UPDATE
      `
      if (!jobRows || jobRows.length === 0) {
        throw new AiError("INVALID_JOB", "Job không tồn tại")
      }
      jobExecutionToken = jobRows[0].execution_token
      jobCancelRequested =
        jobRows[0].cancel_requested || jobRows[0].status === "cancelled"
      jobStatus = jobRows[0].status
    } else {
      const client = tx as unknown as {
        studioJob?: {
          findUnique?: (args: unknown) => Promise<{
            executionToken: string | null
            status: string
            cancelRequested: boolean
          } | null>
        }
      }
      if (client.studioJob && typeof client.studioJob.findUnique === "function") {
        const j = await client.studioJob.findUnique({
          where: { id: ctx.job.id },
          select: { executionToken: true, status: true, cancelRequested: true },
        })
        if (!j) throw new AiError("INVALID_JOB", "Job không tồn tại")
        jobExecutionToken = j.executionToken
        jobCancelRequested = j.cancelRequested || j.status === "cancelled"
        jobStatus = j.status
      }
    }

    if (jobCancelRequested || jobStatus === "cancelled") {
      throw new AiError("CANCELLED", "Job đã bị người dùng hủy")
    }
    if (!jobExecutionToken || jobExecutionToken !== ctx.executionToken) {
      throw new AiError(
        "STALE_EXECUTION",
        `Job execution token đã cũ: kỳ vọng ${ctx.executionToken}, thực tế ${jobExecutionToken}`
      )
    }

    // 2. Kiểm tra và khóa StudioVideo
    let videoExecutionToken: string | null = null
    if ("$queryRaw" in tx && typeof tx.$queryRaw === "function") {
      const videoRows = await tx.$queryRaw<
        Array<{ execution_token: string | null; status: string }>
      >`
        SELECT execution_token, status
        FROM studio_videos
        WHERE id = ${video.id}
        FOR UPDATE
      `
      if (!videoRows || videoRows.length === 0) {
        throw new AiError("VIDEO_NOT_FOUND", "Video không tồn tại")
      }
      videoExecutionToken = videoRows[0].execution_token
    } else {
      const client = tx as unknown as {
        studioVideo?: {
          findUnique?: (args: unknown) => Promise<{
            executionToken: string | null
          } | null>
        }
      }
      if (client.studioVideo && typeof client.studioVideo.findUnique === "function") {
        const v = await client.studioVideo.findUnique({
          where: { id: video.id },
          select: { executionToken: true },
        })
        if (!v) throw new AiError("VIDEO_NOT_FOUND", "Video không tồn tại")
        videoExecutionToken = v.executionToken
      }
    }

    if (!videoExecutionToken || videoExecutionToken !== ctx.executionToken) {
      throw new AiError(
        "STALE_EXECUTION",
        `Video execution token đã cũ: kỳ vọng ${ctx.executionToken}, thực tế ${videoExecutionToken}`
      )
    }

    // 3. Xóa phân cảnh cũ và tạo phân cảnh mới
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
          continuity: sc.continuity,
        },
      })
    }

    // 4. Cập nhật trạng thái video có điều kiện executionToken
    const videoUpdated = await tx.studioVideo.updateMany({
      where: { id: video.id, executionToken: ctx.executionToken },
      data: {
        status: "awaiting_review",
        scriptIssues:
          issues.length > 0
            ? (issues as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
      },
    })
    if (videoUpdated.count === 0) {
      throw new AiError("STALE_EXECUTION", "Video đã bị thay đổi bởi tiến trình khác")
    }
  })

  await ctx.log(`Đã tạo thành công ${scenesToCreate.length} phân cảnh cho video ${video.id}`)

  return {
    scenes: parsedScript.scenes.length,
    ...(totalUsage ? { usage: totalUsage } : {}),
    attempts,
  }
}

export type RunAiCheckJobResult = { reply: string; model: string } | {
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

  if (ctx.job.payload && typeof ctx.job.payload === "object" && "helloTest" in ctx.job.payload && ctx.job.payload.helloTest === true) {
    const response = await chatCompletion(cred, [{ role: "user", content: "Hello" }], fetchImpl)
    return { reply: response.content.slice(0, 4000), model: cred.model }
  }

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
