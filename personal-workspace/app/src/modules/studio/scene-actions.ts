"use server"

import { revalidatePath } from "next/cache"
import type { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { getSelectedScriptwriterAi } from "@/modules/api-keys/api-keys-repo"
import { getStudioUser } from "./access"
import { enqueueJob, requestCancel } from "./jobs"
import { buildMuseScriptPromptForVideo } from "./muse-script-request"
import { SCRIPT_PROMPT_MAX_CHARS } from "./script-prompt"
import {
  MAX_SCENES,
  SceneInputSchema,
  validateDialogue,
  type SceneInput,
} from "./script-schema"
import { getVideoForUser, requirePipeline } from "./videos"

export type SaveScenesResult =
  | { ok: true }
  | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" | "INVALID_STATUS" | "BUSY" }
  | { ok: false; code: "INVALID"; scene: number; field: string; reason?: string }

export type RewriteScriptResult =
  | { ok: true; jobId: string }
  | {
      ok: false
      code: "FORBIDDEN" | "NOT_FOUND" | "BUSY" | "NO_AI_KEY" | "HAS_CLIPS" | "INVALID"
    }

export type CancelJobResult =
  | { ok: true }
  | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" }

export type UpdateVideoCastResult =
  | { ok: true }
  | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" }

/**
 * Cập nhật danh sách nhân vật và bối cảnh chính cho toàn bộ video.
 */
export async function updateVideoCast(
  videoId: string,
  characterIds: string[],
  settingIds: string[]
): Promise<UpdateVideoCastResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  const video = await prisma.studioVideo.findFirst({
    where: { id: videoId, userId: user.id },
  })
  if (!video) {
    return { ok: false, code: "NOT_FOUND" }
  }
  requirePipeline(video, "ai_muse")

  await prisma.studioVideo.update({
    where: { id: video.id },
    data: {
      characterIds,
      settingIds,
    },
  })

  revalidatePath(`/youtube/videos/${video.id}`)
  return { ok: true }
}

/**
 * Lưu danh sách cảnh của video theo đúng thứ tự.
 * Cảnh có id thuộc video sẽ update, cảnh không có id sẽ create, cảnh cũ không còn sẽ delete.
 */
export async function saveScenes(
  videoId: string,
  scenes: Array<SceneInput & { id?: string; duration?: number }>
): Promise<SaveScenesResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  if (!videoId || typeof videoId !== "string") {
    return { ok: false, code: "NOT_FOUND" }
  }

  const video = await prisma.studioVideo.findFirst({
    where: { id: videoId, userId: user.id },
    include: { scenes: { select: { id: true } } },
  })

  if (!video) {
    return { ok: false, code: "NOT_FOUND" }
  }
  requirePipeline(video, "ai_muse")

  if (
    video.status !== "awaiting_review" &&
    video.status !== "draft" &&
    video.status !== "editing"
  ) {
    return { ok: false, code: "INVALID_STATUS" }
  }

  const busyJob = prisma.studioJob
    ? await prisma.studioJob.findFirst({
        where: {
          videoId: video.id,
          userId: user.id,
          status: { in: ["queued", "running"] },
        },
      })
    : null
  if (busyJob) {
    return { ok: false, code: "BUSY" }
  }

  if (!Array.isArray(scenes) || scenes.length === 0 || scenes.length > MAX_SCENES) {
    return { ok: false, code: "INVALID", scene: 0, field: "scenes" }
  }

  const libItems = await prisma.studioLibraryItem.findMany({
    where: { userId: user.id },
    select: { id: true, kind: true },
  })

  const validCharIds = new Set(
    libItems.filter((x) => x.kind === "character").map((x) => x.id)
  )
  const validSettingIds = new Set(
    libItems.filter((x) => x.kind === "setting").map((x) => x.id)
  )

  for (let i = 0; i < scenes.length; i++) {
    const sc = scenes[i]
    if (!sc || typeof sc !== "object") {
      return { ok: false, code: "INVALID", scene: i, field: "scene" }
    }

    // 1. Kiểm tra dialogue trước
    if (!Array.isArray(sc.dialogue)) {
      return { ok: false, code: "INVALID", scene: i, field: "dialogue" }
    }
    const dRes = validateDialogue(sc.dialogue, sc.duration ?? 10)
    if (!dRes.ok) {
      return {
        ok: false,
        code: "INVALID",
        scene: i,
        field: "dialogue",
        reason: dRes.reason,
      }
    }

    // 2. Kiểm tra schema tổng thể (action độ dài, characterIds độ dài...)
    const parsed = SceneInputSchema.safeParse(sc)
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      const field = String(issue?.path?.[0] ?? "scene")
      const reason = issue?.message
      return {
        ok: false,
        code: "INVALID",
        scene: i,
        field,
        ...(reason ? { reason } : {}),
      }
    }

    // 3. Mọi characterId phải thuộc thư viện nhân vật của người dùng
    for (const charId of sc.characterIds) {
      if (!validCharIds.has(charId)) {
        return {
          ok: false,
          code: "INVALID",
          scene: i,
          field: "characterIds",
        }
      }
    }

    // 4. settingId nếu có phải thuộc thư viện bối cảnh của người dùng
    if (sc.settingId !== null && sc.settingId !== undefined) {
      if (!validSettingIds.has(sc.settingId)) {
        return {
          ok: false,
          code: "INVALID",
          scene: i,
          field: "settingId",
        }
      }
    }
  }

  const existingSceneIds = new Set(video.scenes.map((s) => s.id))
  let existingSceneMap = new Map<
    string,
    { id: string; action?: string; needsFix?: boolean }
  >()
  if (prisma.studioScene?.findMany) {
    const existingDetails = await prisma.studioScene.findMany({
      where: { videoId: video.id },
      select: { id: true, action: true, needsFix: true },
    })
    existingSceneMap = new Map(existingDetails.map((s) => [s.id, s]))
  }
  const keptIds = new Set(
    scenes
      .map((s) => s.id)
      .filter((id): id is string => Boolean(id && existingSceneIds.has(id)))
  )

  await prisma.$transaction(async (tx) => {
    // Xóa các cảnh không còn được giữ
    await tx.studioScene.deleteMany({
      where: {
        videoId: video.id,
        id: { notIn: Array.from(keptIds) },
      },
    })

    // Cập nhật hoặc tạo mới từng cảnh theo position
    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i]
      if (sc.id && existingSceneIds.has(sc.id)) {
        const existing = existingSceneMap.get(sc.id)
        const shouldResetNeedsFix = Boolean(
          existing?.needsFix && existing.action !== sc.action.trim()
        )
        await tx.studioScene.update({
          where: { id: sc.id },
          data: {
            position: i,
            duration: sc.duration ?? 10,
            action: sc.action.trim(),
            characterIds: sc.characterIds,
            settingId: sc.settingId ?? null,
            dialogue: sc.dialogue as Prisma.InputJsonValue,
            continuity: sc.continuity?.trim() || null,
            transitionMode: sc.transitionMode ?? "continue",
            ...(shouldResetNeedsFix ? { needsFix: false } : {}),
          },
        })
      } else {
        await tx.studioScene.create({
          data: {
            videoId: video.id,
            position: i,
            duration: sc.duration ?? 10,
            action: sc.action.trim(),
            characterIds: sc.characterIds,
            settingId: sc.settingId ?? null,
            dialogue: sc.dialogue as Prisma.InputJsonValue,
            continuity: sc.continuity?.trim() || null,
            transitionMode: sc.transitionMode ?? "continue",
          },
        })
      }
    }
  })

  if (video.status === "editing") {
    const updated = await getVideoForUser(prisma, user.id, video.id)
    const hasUnreadyClip = updated?.scenes.some(
      (s) => s.clipState === "none" || s.clipState === "stale"
    )
    if (hasUnreadyClip) {
      await prisma.studioVideo.update({
        where: { id: video.id },
        data: { status: "awaiting_review" },
      })
    }
  }

  revalidatePath(`/youtube/videos/${video.id}`)
  return { ok: true }
}

/**
 * Enqueue lại job ai_script để AI viết lại kịch bản cho video.
 */
export async function rewriteScript(
  videoId: string,
  castOptions?: { characterIds?: string[]; settingIds?: string[] }
): Promise<RewriteScriptResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  if (!videoId || typeof videoId !== "string") {
    return { ok: false, code: "NOT_FOUND" }
  }

  const video = await prisma.studioVideo.findFirst({
    where: { id: videoId, userId: user.id },
  })
  if (!video) {
    return { ok: false, code: "NOT_FOUND" }
  }
  requirePipeline(video, "ai_muse")

  const clipCount = prisma.studioClip
    ? await prisma.studioClip.count({ where: { videoId } })
    : 0
  if (clipCount > 0) {
    return { ok: false, code: "HAS_CLIPS" }
  }

  const activeJob = await prisma.studioJob.findFirst({
    where: {
      videoId: video.id,
      userId: user.id,
      type: "ai_script",
      status: { in: ["queued", "running"] },
    },
  })
  if (activeJob) {
    return { ok: false, code: "BUSY" }
  }

  // Key nằm ở provider đã chọn (api-keys), không còn ở cột legacy studioAiSettings.apiKeyEnc.
  const selection = await getSelectedScriptwriterAi(user.id)
  if (!selection?.provider.hasKey) {
    return { ok: false, code: "NO_AI_KEY" }
  }

  // Prompt dựng từ DB theo đúng nhân vật/bối cảnh sẽ lưu; worker gửi nguyên văn.
  const prompt = await buildMuseScriptPromptForVideo(prisma, {
    ...video,
    characterIds: castOptions?.characterIds ?? video.characterIds,
    settingIds: castOptions?.settingIds ?? video.settingIds,
  })
  if (prompt.length > SCRIPT_PROMPT_MAX_CHARS) {
    return { ok: false, code: "INVALID" }
  }

  try {
    const { id: jobId } = await enqueueJob(prisma, {
      userId: user.id,
      type: "ai_script",
      videoId: video.id,
      payload: { prompt },
      videoUpdate: {
        allowedStatuses: ["draft", "awaiting_review", "editing"],
        targetStatus: "writing_script",
        extraData: {
          ...(castOptions?.characterIds
            ? { characterIds: castOptions.characterIds }
            : {}),
          ...(castOptions?.settingIds
            ? { settingIds: castOptions.settingIds }
            : {}),
        },
      },
    })

    revalidatePath(`/youtube/videos/${video.id}`)
    return { ok: true, jobId }
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message === "VIDEO_BUSY_OR_INVALID" ||
        err.message === "JOB_ALREADY_EXISTS")
    ) {
      return { ok: false, code: "BUSY" }
    }
    throw err
  }
}

/**
 * Hủy job đang chạy hoặc trong hàng đợi.
 */
export async function cancelJob(jobId: string): Promise<CancelJobResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  if (!jobId || typeof jobId !== "string") {
    return { ok: false, code: "NOT_FOUND" }
  }

  const cancelled = await requestCancel(prisma, user.id, jobId)
  if (!cancelled) {
    return { ok: false, code: "NOT_FOUND" }
  }

  return { ok: true }
}
