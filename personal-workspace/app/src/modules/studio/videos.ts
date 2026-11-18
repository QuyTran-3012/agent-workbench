import fs from "node:fs"
import type { PrismaClient, StudioJob } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { type ClipView, sceneClipState } from "./clips"
import { TARGET_SECONDS_MAX, TARGET_SECONDS_MIN } from "./duration"
import { buildScenePrompt } from "./prompt"
import type { DialogueLine } from "./script-schema"
import type { ScriptIssue } from "./script-job"
import { videoDir } from "./storage"
import { withVideoLock } from "./video-lock"

import { PIPELINES, type PipelineId } from "./pipelines"

export { PIPELINES, type PipelineId }

/** Muse-only actions call this first so a philosophy video can't be pushed through them. */
export function requirePipeline(
  video: { pipeline: string },
  expected: PipelineId
): void {
  if (video.pipeline !== expected) throw new Error("WRONG_PIPELINE")
}

export type CreateVideoInput = {
  /** Defaults to "ai_muse". */
  pipeline?: PipelineId
  voiceId?: string
  voiceSpeed?: number
  idea: string
  style: string
  aspect: "16:9" | "9:16"
  language: "vi" | "en"
  characterIds?: string[]
  settingIds?: string[]
  /** Wanted output length in seconds; null lets the AI decide. */
  targetSeconds?: number | null
  /** "idea": AI writes the story; "script": AI converts a detailed script to JSON. */
  sourceKind?: SourceKind
  museAccountId?: string | null
}

export type SourceKind = "idea" | "script"
export const IDEA_MAX_CHARS = 4000
export const SCRIPT_MAX_CHARS = 20000

export function isValidVideoSource(
  text: string,
  sourceKind: SourceKind,
  targetSeconds: number | null
): boolean {
  const max = sourceKind === "script" ? SCRIPT_MAX_CHARS : IDEA_MAX_CHARS
  if (text.length < 1 || text.length > max) return false
  if (targetSeconds === null) return true
  return (
    Number.isInteger(targetSeconds) &&
    targetSeconds >= TARGET_SECONDS_MIN &&
    targetSeconds <= TARGET_SECONDS_MAX
  )
}

export type VideoListItem = {
  id: string
  name: string
  status: string
  aspect: string
  pipeline: string
  createdAt: Date
  /** Có bản render demo đang xếp hàng hoặc chạy. */
  rendering: boolean
  /** Job tạo giọng/ảnh/kịch bản đang chạy: loại job và tiến độ (nếu có). */
  job: { type: string; progress: string | null } | null
}

function isConflictError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false
  const errorObj = err as { code?: string; message?: string }
  if (errorObj.code === "P2002" || errorObj.code === "P2034") {
    return true
  }
  const message = String(errorObj.message || "")
  if (
    message.includes("Unique constraint") ||
    message.includes("unique constraint") ||
    message.includes("could not serialize access") ||
    message.includes("deadlock detected")
  ) {
    return true
  }
  return false
}

/**
 * Tạo một video mới cho userId trong transaction an toàn tranh chấp.
 * Tự động tính index = max + 1 và đặt tên video theo định dạng "video-muse-ai-N".
 * Thử lại tối đa 5 lần nếu gặp xung đột P2002 khi nhiều lệnh tạo video chạy song song.
 */
export async function createVideo(
  db: PrismaClient,
  userId: string,
  input: CreateVideoInput
): Promise<{ id: string; name: string }> {
  if (!input || typeof input !== "object") {
    throw new Error("INVALID_VIDEO_INPUT")
  }

  if (typeof input.idea !== "string" || typeof input.style !== "string") {
    throw new Error("INVALID_VIDEO_INPUT")
  }

  const trimmedIdea = input.idea.trim()
  const trimmedStyle = input.style.trim()
  const sourceKind: SourceKind = input.sourceKind === "script" ? "script" : "idea"
  const targetSeconds = input.targetSeconds ?? null

  if (!isValidVideoSource(trimmedIdea, sourceKind, targetSeconds)) {
    throw new Error("INVALID_VIDEO_INPUT")
  }

  if (trimmedStyle.length > 500) {
    throw new Error("INVALID_VIDEO_INPUT")
  }

  const pipeline: PipelineId = input.pipeline ?? "ai_muse"
  if (!PIPELINES.some((p) => p.id === pipeline && p.enabled)) {
    throw new Error("INVALID_VIDEO_INPUT")
  }
  const isPhilo = pipeline === "philosophy"
  const aspect = input.aspect
  const language = input.language

  if (aspect !== "16:9" && aspect !== "9:16") {
    throw new Error("INVALID_VIDEO_INPUT")
  }

  if (language !== "vi" && language !== "en") {
    throw new Error("INVALID_VIDEO_INPUT")
  }

  const maxAttempts = 5
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const created = await db.$transaction(async (tx) => {
        let resolvedMuseAccountId: string | null = null
        if (input.museAccountId !== undefined && input.museAccountId !== null) {
          const acc = await tx.studioMuseAccount.findFirst({
            where: { id: input.museAccountId, userId },
            select: { id: true },
          })
          if (!acc) {
            throw new Error("INVALID_MUSE_ACCOUNT")
          }
          resolvedMuseAccountId = acc.id
        } else if (input.museAccountId === undefined) {
          const def = await tx.studioMuseAccount.findFirst({
            where: { userId, isDefault: true },
            select: { id: true },
          })
          resolvedMuseAccountId = def?.id ?? null
        }

        const agg = await tx.studioVideo.aggregate({
          where: { userId },
          _max: { index: true },
        })
        const nextIndex = (agg._max.index ?? 0) + 1
        const name = isPhilo
          ? `video-philo-${nextIndex}`
          : `video-muse-ai-${nextIndex}`

        return await tx.studioVideo.create({
          data: {
            userId,
            index: nextIndex,
            name,
            pipeline,
            ...(isPhilo
              ? { voiceId: input.voiceId ?? null, voiceSpeed: input.voiceSpeed ?? null }
              : {}),
            idea: trimmedIdea,
            style: trimmedStyle,
            aspect,
            language,
            characterIds: input.characterIds ?? [],
            settingIds: input.settingIds ?? [],
            targetSeconds,
            sourceKind,
            museAccountId: resolvedMuseAccountId,
            status: "draft",
          },
          select: { id: true, name: true },
        })
      })

      return created
    } catch (err) {
      if (attempt < maxAttempts && isConflictError(err)) {
        const delayMs = attempt * 15 + Math.floor(Math.random() * 25)
        await new Promise((resolve) => setTimeout(resolve, delayMs))
        continue
      }
      throw err
    }
  }

  throw new Error("FAILED_TO_CREATE_VIDEO")
}

export type DeleteVideoResult =
  | { ok: true }
  | { ok: false; code: "NOT_FOUND" | "BUSY" }

/** Deletes a user's video; scenes and jobs go with it (onDelete: Cascade). Rejects BUSY if active jobs exist. */
export async function deleteVideo(
  db: PrismaClient,
  userId: string,
  id: string
): Promise<DeleteVideoResult> {
  const result = await withVideoLock(db, id, async (tx) => {
    const activeJob = await tx.studioJob.findFirst({
      where: {
        videoId: id,
        userId,
        status: { in: ["queued", "running"] },
      },
      select: { id: true },
    })
    if (activeJob) {
      return { ok: false, code: "BUSY" } as const
    }

    const { count } = await tx.studioVideo.deleteMany({ where: { id, userId } })
    return count > 0
      ? ({ ok: true } as const)
      : ({ ok: false, code: "NOT_FOUND" } as const)
  })

  if (result.ok) {
    await fs.promises.rm(videoDir(userId, id), { recursive: true, force: true })
  }
  return result
}

/**
 * Trả danh sách video của userId, sắp xếp mới nhất trước (createdAt desc, index desc).
 */
export async function listVideos(
  userId: string,
  db: PrismaClient = prisma,
  opts?: { pipeline?: PipelineId }
): Promise<VideoListItem[]> {
  const rows = await db.studioVideo.findMany({
    where: { userId, ...(opts?.pipeline ? { pipeline: opts.pipeline } : {}) },
    select: {
      id: true,
      name: true,
      status: true,
      aspect: true,
      pipeline: true,
      createdAt: true,
      demoRenders: {
        where: { status: { in: ["queued", "rendering"] } },
        select: { id: true },
        take: 1,
      },
      jobs: {
        where: { status: { in: ["queued", "running"] }, type: { in: ["philo_script", "philo_tts", "philo_image"] } },
        select: { type: true, log: true },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
    orderBy: [{ createdAt: "desc" }, { index: "desc" }],
  })
  return rows.map(({ demoRenders, jobs, ...v }) => {
    const j = jobs[0]
    let progress: string | null = null
    if (j && Array.isArray(j.log)) {
      for (let k = j.log.length - 1; k >= 0 && !progress; k--) {
        const msg = (j.log[k] as { msg?: unknown } | null)?.msg
        const m = typeof msg === "string" ? /^Tiến độ: (\d+\/\d+), lỗi (\d+)/.exec(msg) : null
        if (m) progress = Number(m[2]) > 0 ? `${m[1]} · ${m[2]} lỗi` : m[1]
      }
    }
    return { ...v, rendering: demoRenders.length > 0, job: j ? { type: j.type, progress } : null }
  })
}

export type VideoForUser = {
  id: string
  userId: string
  index: number
  name: string
  pipeline: string
  idea: string
  style: string
  aspect: string
  language: string
  characterIds: string[]
  settingIds: string[]
  targetSeconds: number | null
  sourceKind: string
  museAccountId: string | null
  museNoVoice: boolean
  museSubtitles: boolean
  museVoiceMerge: boolean
  status: string
  createdAt: Date
  updatedAt: Date
  scenes: Array<{
    id: string
    videoId: string
    position: number
    duration: number
    action: string
    characterIds: string[]
    settingId: string | null
    dialogue: DialogueLine[]
    continuity: string | null
    transitionMode: string
    needsFix: boolean
    prompt: string
    createdAt: Date
    updatedAt: Date
    clips: ClipView[]
    selectedClipId: string | null
    clipState: "none" | "ok" | "stale" | "needs_fix"
  }>
  latestJob: StudioJob | null
  activeJob: { id: string; type: string; status: string } | null
  /** Lần đọc giọng gần nhất: đang chạy thì có tiến độ, lỗi thì có mã lỗi. */
  ttsJob: TtsJobView | null
  scriptIssues: ScriptIssue[]
}

export type TtsJobView = {
  active: boolean
  progress: { done: number; total: number; failed: number } | null
  error: string | null
}

export function toTtsJobView(row: { status: string; error: string | null; log: unknown } | null): TtsJobView | null {
  if (!row) return null
  const log = Array.isArray(row.log) ? row.log : []
  let progress: TtsJobView["progress"] = null
  for (let k = log.length - 1; k >= 0 && !progress; k--) {
    const e = log[k] as unknown
    const msg = typeof e === "string" ? e : typeof (e as { msg?: unknown })?.msg === "string" ? (e as { msg: string }).msg : ""
    const m = /^Tiến độ: (\d+)\/(\d+), lỗi (\d+)/.exec(msg)
    if (m) progress = { done: Number(m[1]), total: Number(m[2]), failed: Number(m[3]) }
  }
  const active = row.status === "queued" || row.status === "running"
  return { active, progress, error: !active && row.status === "failed" ? (row.error ?? "UNKNOWN") : null }
}

/**
 * Lấy chi tiết video kèm danh sách cảnh đã sắp theo position, job mới nhất và scriptIssues.
 * Prompt của từng cảnh được tự động tính toán qua buildScenePrompt dựa vào mô tả nhân vật và bối cảnh trong thư viện.
 */
export async function getVideoForUser(
  db: PrismaClient,
  userId: string,
  id: string
): Promise<VideoForUser | null> {
  if (!userId || !id) return null

  const video = await db.studioVideo.findFirst({
    where: { id, userId },
    include: {
      scenes: {
        orderBy: { position: "asc" },
        include: {
          selectedClip: true,
          clips: {
            orderBy: { version: "desc" },
            include: {
              museAccount: { select: { name: true } },
            },
          },
        },
      },
      jobs: {
        where: { type: { in: ["ai_script", "muse_clips"] } },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  })

  if (!video) return null

  const activeJob = db.studioJob
    ? await db.studioJob.findFirst({
        where: {
          videoId: video.id,
          userId,
          type: { in: ["ai_script", "muse_clips"] },
          status: { in: ["queued", "running"] },
        },
        select: { id: true, type: true, status: true },
        orderBy: { createdAt: "desc" },
      })
    : null

  const ttsJob = db.studioJob
    ? toTtsJobView(
        await db.studioJob.findFirst({
          where: { videoId: video.id, userId, type: "philo_tts" },
          orderBy: { createdAt: "desc" },
          select: { status: true, error: true, log: true },
        })
      )
    : null

  const libraryItems = await db.studioLibraryItem.findMany({
    where: { userId },
  })

  const itemMap = new Map(libraryItems.map((item) => [item.id, item]))

  const language = video.language === "en" ? "en" : "vi"
  const aspect = video.aspect === "9:16" ? "9:16" : "16:9"

  const mappedScenes = video.scenes.map((scene, index) => {
    const characters: Array<{ description: string }> = []
    for (const charId of scene.characterIds) {
      const item = itemMap.get(charId)
      if (item && item.kind === "character") {
        characters.push({ description: item.description })
      }
    }

    let setting: { description: string } | null = null
    if (scene.settingId) {
      const item = itemMap.get(scene.settingId)
      if (item && item.kind === "setting") {
        setting = { description: item.description }
      }
    }

    const dialogue: DialogueLine[] = Array.isArray(scene.dialogue)
      ? (scene.dialogue as unknown as DialogueLine[])
      : []

    const prompt = buildScenePrompt({
      action: scene.action,
      characters,
      setting,
      dialogue,
      language,
      style: video.style,
      aspect,
      duration: scene.duration ?? 10,
      previousContinuity: video.scenes[index - 1]?.continuity ?? null,
      noVoice: video.museNoVoice,
      continuity: scene.continuity,
      transitionMode: scene.transitionMode,
    })

    const rawClips = Array.isArray((scene as { clips?: unknown[] }).clips)
      ? (
          scene as {
            clips: Array<{
              id: string
              version: number
              sentPrompt?: string | null
              width: number
              height: number
              sizeBytes: number
              genMs: number
              attempts: number
              orientationWarning: boolean
              createdAt: Date
              museAccount?: { name: string } | null
            }>
          }
        ).clips
      : []

    const clips: ClipView[] = rawClips.map((c) => ({
      id: c.id,
      version: c.version,
      width: c.width,
      height: c.height,
      sizeBytes: c.sizeBytes,
      genMs: c.genMs,
      attempts: c.attempts,
      orientationWarning: c.orientationWarning,
      createdAt: c.createdAt,
      accountName: c.museAccount?.name ?? null,
      sentPrompt: c.sentPrompt ?? null,
    }))

    const selectedClip =
      (scene as { selectedClip?: { prompt: string } | null }).selectedClip ?? null
    const needsFix = Boolean(scene.needsFix)
    const clipState = sceneClipState({ needsFix }, selectedClip, prompt)

    return {
      id: scene.id,
      videoId: scene.videoId,
      position: scene.position,
      duration: scene.duration ?? 10,
      action: scene.action,
      characterIds: scene.characterIds,
      settingId: scene.settingId ?? null,
      dialogue,
      continuity: scene.continuity ?? null,
      transitionMode: scene.transitionMode ?? "continue",
      needsFix,
      prompt,
      createdAt: scene.createdAt,
      updatedAt: scene.updatedAt,
      clips,
      selectedClipId: scene.selectedClipId ?? null,
      clipState,
    }
  })

  const { jobs, ...videoData } = video

  return {
    ...videoData,
    scenes: mappedScenes,
    latestJob: jobs[0] ?? null,
    activeJob: activeJob ?? null,
    ttsJob,
    scriptIssues: Array.isArray(video.scriptIssues)
      ? (video.scriptIssues as unknown as ScriptIssue[])
      : [],
  }
}

