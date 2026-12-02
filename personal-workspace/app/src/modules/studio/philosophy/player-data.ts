import type { Prisma, PrismaClient } from "@/generated/prisma/client"
import { DEFAULT_TAIL, parseLayout, sceneFrames, type PhiloLayout } from "../remotion/philosophy-timing"
import { parseTransition, resolveSceneTransitions, TRANSITION_IDS, type TransitionId } from "../remotion/transitions"
import type { PhilosophyCompositionProps } from "../remotion/types"
import { isSceneAudioFresh } from "./audio-hash"
import { imagePromptsForScenes, isImageStale } from "./image-stale"
import type { CitCue } from "./cit-client"
import {
  PhiloMotionSchema,
  StoredQuoteSchema,
  TiktokCaptionSchema,
  MusicOptionSchema,
  type PhiloMeta,
  type PhiloMotion,
  type StoredQuote,
} from "./script-schema"

type Db = PrismaClient | Prisma.TransactionClient

export type PhiloStage = "writing" | "review" | "preparing" | "ready" | "rendering" | "rendered"

type StageVideo = {
  status: string
  voiceId: string | null
  voiceSpeed: number | null
  rendering?: boolean
  hasCompletedRender?: boolean
}
type StageScene = {
  narration: string | null
  imageAssetId: string | null
  audioAssetId: string | null
  audioTextHash: string | null
  imageStale?: boolean
}

/** Tính từ dữ liệu, không lưu. */
export function philoStage(video: StageVideo, scenes: StageScene[]): PhiloStage {
  if (video.status === "writing_script") return "writing"
  if (video.rendering) return "rendering"
  const complete = (s: StageScene) => Boolean(s.imageAssetId) && !s.imageStale && isSceneAudioFresh(s, video)
  if (scenes.length > 0 && scenes.every(complete)) return video.hasCompletedRender ? "rendered" : "ready"
  return scenes.some((s) => s.imageAssetId || s.audioAssetId) ? "preparing" : "review"
}

export type PhiloSceneView = {
  id: string
  position: number
  name: string
  narration: string
  visual: string
  quotes: StoredQuote[]
  motion: PhiloMotion
  tailFrames: number | null
  imageAssetId: string | null
  /** Ngày giờ tạo file ảnh hiện tại. */
  imageCreatedAt: Date | null
  imageStale: boolean
  imagePrompt?: string | null
  /** Ảnh cũ của cảnh, mới nhất trước. */
  imageHistory: { id: string; assetId: string; createdAt: Date; assetCreatedAt: Date | null; prompt?: string | null }[]
  hasAudio: boolean
  audioUrl: string | null
  audioCues: { start: number; end: number; text: string }[]
  audioFresh: boolean
  audioDurationMs: number | null
  styleId: string | null
  visualMoodId?: string | null
  visualPresetId?: string | null
  transition?: TransitionId | null
}

export type PhiloDemoView = {
  id: string
  status: string
  progress: number
  error: string | null
  createdAt: Date
  version: number
  sizeBytes: number | null
  durationSeconds: number | null
}

export type PhiloDetailData = {
  video: {
    id: string
    name: string
    status: string
    voiceId: string | null
    voiceName: string | null
    voiceSpeed: number | null
    language: "vi" | "en"
    idea: string
    sourceKind: "idea" | "script"
    targetSeconds: number | null
    aspect: "16:9" | "9:16"
    style: string
    musicAssetId: string | null
    musicVolume: number
    styleId: string | null
    layout: PhiloLayout
    transition?: TransitionId
    outroAssetId: string | null
    outroEnabled: boolean
    meta: PhiloMeta | null
  }
  scenes: PhiloSceneView[]
  stage: PhiloStage
  activeJob: { id: string; type: string; status: string; lastLog: string | null; progress: { done: number; total: number; failed: number } | null } | null
  lastJobError: string | null
  demos: PhiloDemoView[]
  playerProps: PhilosophyCompositionProps | null
}

const DEFAULT_MOTION: PhiloMotion = { zoom: [1, 1.08], pan: "none", tick: false }
const VALID_TRANSITIONS: ReadonlySet<string> = new Set(TRANSITION_IDS)
const parseSceneTransition = (v: unknown): TransitionId | null =>
  typeof v === "string" && VALID_TRANSITIONS.has(v) ? (v as TransitionId) : null
const assetUrl = (id: string) => `/api/studio/assets/${id}`

async function loadVideo(db: Db, userId: string, videoId: string) {
  return db.studioVideo.findFirst({
    where: { id: videoId, userId },
    include: {
      scenes: {
        orderBy: { position: "asc" },
        include: { imageHistory: { orderBy: [{ createdAt: "desc" }, { id: "desc" }] } },
      },
    },
  })
}
type LoadedVideo = NonNullable<Awaited<ReturnType<typeof loadVideo>>>

function buildPlayerProps(video: LoadedVideo, expectedPrompts: Map<string, string>): PhilosophyCompositionProps | null {
  if (video.scenes.length === 0) return null
  const transitions = resolveSceneTransitions(
    video.transition,
    video.scenes.map((s) => s.transition)
  )
  const scenes: PhilosophyCompositionProps["scenes"] = []
  for (const [i, s] of video.scenes.entries()) {
    if (!s.imageAssetId || !s.audioAssetId || s.audioDurationMs == null || !Array.isArray(s.audioCues)) {
      return null
    }
    if (!isSceneAudioFresh(s, video) || isImageStale(s, video.styleId, expectedPrompts.get(s.id))) return null
    const motion = PhiloMotionSchema.safeParse(s.motion)
    const quotes = StoredQuoteSchema.array().safeParse(s.quotes ?? [])
    scenes.push({
      imageUrl: assetUrl(s.imageAssetId),
      title: s.name ?? "",
      audioUrl: assetUrl(s.audioAssetId),
      durationInFrames: sceneFrames(s.audioDurationMs, s.tailFrames ?? DEFAULT_TAIL),
      cues: s.audioCues as unknown as CitCue[],
      quotes: quotes.success ? quotes.data.map((q) => q.text) : [],
      motion: motion.success ? motion.data : DEFAULT_MOTION,
      transition: transitions[i],
    })
  }
  // shortcut: tick và logo chưa có file được cấp phép, giống render-job (end card chỉ hiện chữ).
  return {
    aspect: video.aspect === "16:9" ? "16:9" : "9:16",
    layout: parseLayout(video.layout),
    scenes,
    outroUrl: video.outroEnabled && video.outroAssetId ? assetUrl(video.outroAssetId) : null,
    musicUrl: video.musicAssetId ? assetUrl(video.musicAssetId) : null,
    musicVolume: video.musicVolume,
    tickUrl: null,
    logoUrl: null,
  }
}

/** Props cho Player; null khi có cảnh thiếu ảnh hoặc audio (còn mới). */
export async function getPhiloPlayerData(
  db: Db,
  userId: string,
  videoId: string
): Promise<PhilosophyCompositionProps | null> {
  const video = await loadVideo(db, userId, videoId)
  return video ? buildPlayerProps(video, await imagePromptsForScenes(db, video, video.scenes)) : null
}

/** Mọi dữ liệu trang chi tiết video triết lý; null khi không phải video của user hoặc sai pipeline. */
export async function getPhiloDetailData(
  db: Db,
  userId: string,
  videoId: string
): Promise<PhiloDetailData | null> {
  const video = await loadVideo(db, userId, videoId)
  if (!video || video.pipeline !== "philosophy") return null

  const expectedPrompts = await imagePromptsForScenes(db, video, video.scenes)
  const assetIds = video.scenes.flatMap((s) => [s.imageAssetId, ...s.imageHistory.map((h) => h.assetId)]).filter((x): x is string => Boolean(x))
  const assetDates = new Map(
    (await db.studioAsset.findMany({ where: { id: { in: assetIds } }, select: { id: true, createdAt: true } })).map((a) => [a.id, a.createdAt])
  )
  const [voice, jobs, demos] = await Promise.all([
    video.voiceId
      ? db.studioVoice.findUnique({ where: { id: video.voiceId }, select: { name: true } })
      : null,
    db.studioJob.findMany({
      where: { videoId, userId, type: { in: ["philo_script", "philo_tts", "philo_image", "muse_demo_render"] } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    db.studioDemoRender.findMany({
      where: { videoId, userId },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { snapshot: { select: { version: true } } },
    }),
  ])

  const active = jobs.find((j) => j.status === "queued" || j.status === "running") ?? null
  const log = Array.isArray(active?.log) ? (active.log as unknown[]) : []
  const msgOf = (e: unknown): string => (typeof e === "string" ? e : typeof (e as { msg?: unknown })?.msg === "string" ? (e as { msg: string }).msg : "")
  const lastLog = log.length ? msgOf(log[log.length - 1]) || null : null
  let progress: { done: number; total: number; failed: number } | null = null
  for (let k = log.length - 1; k >= 0 && !progress; k--) {
    const m = /^Tiến độ: (\d+)\/(\d+), lỗi (\d+)/.exec(msgOf(log[k]))
    if (m) progress = { done: Number(m[1]), total: Number(m[2]), failed: Number(m[3]) }
  }
  const latest = jobs[0]
  const raw = video.philoMeta as PhiloMeta | null
  const tiktok = TiktokCaptionSchema.safeParse(raw?.tiktok)
  const musicParsed = MusicOptionSchema.array().max(3).safeParse(raw?.music)
  const music = musicParsed.success ? musicParsed.data : undefined

  return {
    video: {
      id: video.id,
      name: video.name,
      status: video.status,
      voiceId: video.voiceId,
      voiceName: voice?.name ?? null,
      voiceSpeed: video.voiceSpeed,
      language: video.language === "en" ? "en" : "vi",
      idea: video.idea,
      sourceKind: video.sourceKind === "script" ? "script" : "idea",
      targetSeconds: video.targetSeconds,
      aspect: video.aspect === "16:9" ? "16:9" : "9:16",
      style: video.style,
      musicAssetId: video.musicAssetId,
      musicVolume: video.musicVolume,
      styleId: video.styleId,
      layout: parseLayout(video.layout),
      transition: parseTransition(video.transition),
      outroAssetId: video.outroAssetId,
      outroEnabled: video.outroEnabled,
      meta: tiktok.success && raw ? {
        title: raw.title,
        tiktok: tiktok.data,
        music,
        rawOutput: typeof raw.rawOutput === "string" ? raw.rawOutput : undefined,
        visualMoodId: video.visualMoodId ?? (typeof raw.visualMoodId === "string" ? raw.visualMoodId : undefined),
        visualPresetId: video.visualPresetId ?? (typeof raw.visualPresetId === "string" ? raw.visualPresetId : undefined),
      } : null,
    },
    scenes: video.scenes.map((s) => {
      const motion = PhiloMotionSchema.safeParse(s.motion)
      const quotes = StoredQuoteSchema.array().safeParse(s.quotes ?? [])
      return {
        id: s.id,
        position: s.position,
        name: s.name ?? "",
        narration: s.narration ?? "",
        visual: s.visual ?? "",
        quotes: quotes.success ? quotes.data : [],
        motion: motion.success ? motion.data : DEFAULT_MOTION,
        tailFrames: s.tailFrames,
        imageAssetId: s.imageAssetId,
        imageCreatedAt: s.imageAssetId ? (assetDates.get(s.imageAssetId) ?? null) : null,
        imageStale: isImageStale(s, video.styleId, expectedPrompts.get(s.id)),
        imagePrompt: s.imagePrompt ?? null,
        imageHistory: s.imageHistory.map((h) => ({ id: h.id, prompt: h.prompt ?? null, assetId: h.assetId, createdAt: h.createdAt, assetCreatedAt: assetDates.get(h.assetId) ?? null })),
        hasAudio: Boolean(s.audioAssetId),
        audioUrl: s.audioAssetId ? assetUrl(s.audioAssetId) : null,
        audioCues: Array.isArray(s.audioCues) ? (s.audioCues as unknown as { start: number; end: number; text: string }[]) : [],
        audioFresh: isSceneAudioFresh(s, video),
        audioDurationMs: s.audioDurationMs,
        styleId: s.styleId,
        visualMoodId: s.visualMoodId,
        visualPresetId: s.visualPresetId,
        transition: parseSceneTransition(s.transition),
      }
    }),
    stage: philoStage(
      {
        status: video.status,
        voiceId: video.voiceId,
        voiceSpeed: video.voiceSpeed,
        rendering: active?.type === "muse_demo_render",
        hasCompletedRender: demos[0]?.status === "completed",
      },
      video.scenes.map((s) => ({ ...s, imageStale: isImageStale(s, video.styleId, expectedPrompts.get(s.id)) }))
    ),
    activeJob: active
      ? {
          id: active.id,
          type: active.type,
          status: active.status,
          lastLog,
          progress,
        }
      : null,
    lastJobError: !active && latest?.status === "failed" ? (latest.error ?? "UNKNOWN") : null,
    demos: demos.map((d) => ({
      id: d.id,
      status: d.status,
      progress: d.progress,
      error: d.error,
      createdAt: d.createdAt,
      version: d.snapshot.version,
      sizeBytes: d.sizeBytes,
      durationSeconds: d.durationSeconds,
    })),
    playerProps: buildPlayerProps(video, expectedPrompts),
  }
}
