import crypto from "node:crypto"
import fs from "node:fs"
import type { Prisma, PrismaClient, StudioVideoSnapshot } from "@/generated/prisma/client"
import {
  DEFAULT_TAIL,
  PHILO_FPS,
  philoDimensions,
  type PhiloAspect,
  type PhiloLayout,
  parseLayout,
  sceneFrameList,
  sceneFrames,
  totalFrames,
} from "../remotion/philosophy-timing"
import {
  DEFAULT_TRANSITION,
  parseTransition,
  TRANSITION_IDS,
  type TransitionId,
} from "../remotion/transitions"
import { assetPath } from "../storage"
import { imagePromptsForScenes, isImageStale } from "./image-stale"
import { withVideoLock } from "../video-lock"
import { cuesMatchNarration, isSceneAudioFresh } from "./audio-hash"
import type { CitCue } from "./cit-client"
import {
  missingQuotes,
  PhiloMotionSchema,
  StoredQuoteSchema,
  type PhiloMotion,
  type StoredQuote,
} from "./script-schema"

export type PhiloSnapshotManifest = {
  version: number
  pipeline: "philosophy"
  videoId: string
  aspect: PhiloAspect
  layout?: PhiloLayout
  transition?: TransitionId
  width: number
  height: number
  fps: 30
  totalFrames: number
  totalDurationMs: number
  musicAssetId: string | null
  musicVolume?: number
  outroAssetId?: string | null
  scenes: Array<{
    sceneId: string
    position: number
    imageAssetId: string
    audioAssetId: string
    audioDurationMs: number
    audioCues: CitCue[]
    durationInFrames: number
    narration: string
    name?: string
    quotes: StoredQuote[]
    motion: PhiloMotion
    tailFrames: number
    transition?: TransitionId
  }>
}

export type PhiloSnapshotErrorCode =
  | "NO_SCENES"
  | "SCENE_MISSING_IMAGE"
  | "SCENE_MISSING_AUDIO"
  | "STALE_AUDIO"
  | "STALE_IMAGE"
  | "CUES_TEXT_MISMATCH"
  | "QUOTE_NOT_IN_NARRATION"
  | "ASSET_FILE_NOT_FOUND"

export type PhiloSnapshotError = {
  code: PhiloSnapshotErrorCode
  sceneId?: string
  position?: number
}

type Db = PrismaClient | Prisma.TransactionClient
type ManifestData = Omit<PhiloSnapshotManifest, "version">

const DEFAULT_MOTION: PhiloMotion = { zoom: [1, 1.1], pan: "none", tick: false }
const VALID_TRANSITIONS: ReadonlySet<string> = new Set(TRANSITION_IDS)
const parseSceneTransition = (v: unknown): TransitionId | null =>
  typeof v === "string" && VALID_TRANSITIONS.has(v) ? (v as TransitionId) : null

export async function validatePhiloSnapshot(
  db: Db,
  userId: string,
  videoId: string
): Promise<
  | { ok: true; manifestData: ManifestData; snapshotHash: string }
  | { ok: false; error: PhiloSnapshotError }
> {
  const video = await db.studioVideo.findFirst({
    where: { id: videoId, userId },
    include: { scenes: { orderBy: { position: "asc" } } },
  })
  if (!video || video.scenes.length === 0) return { ok: false, error: { code: "NO_SCENES" } }

  const expectedPrompts = await imagePromptsForScenes(db, video, video.scenes)
  const scenes: ManifestData["scenes"] = []
  for (const s of video.scenes) {
    const at = { sceneId: s.id, position: s.position }
    const fail = (code: PhiloSnapshotErrorCode) =>
      ({ ok: false, error: { code, ...at } }) as const
    const narration = s.narration ?? ""

    if (!s.imageAssetId) return fail("SCENE_MISSING_IMAGE")
    if (isImageStale(s, video.styleId, expectedPrompts.get(s.id))) return fail("STALE_IMAGE")
    if (!s.audioAssetId || s.audioDurationMs == null || !Array.isArray(s.audioCues)) {
      return fail("SCENE_MISSING_AUDIO")
    }
    if (!isSceneAudioFresh(s, video)) return fail("STALE_AUDIO")
    const audioCues = s.audioCues as unknown as CitCue[]
    if (!cuesMatchNarration(audioCues, narration)) return fail("CUES_TEXT_MISMATCH")

    const quotes = StoredQuoteSchema.array().safeParse(s.quotes ?? [])
    if (!quotes.success || missingQuotes(narration, quotes.data).length > 0) {
      return fail("QUOTE_NOT_IN_NARRATION")
    }
    if (
      !fs.existsSync(assetPath(userId, s.imageAssetId)) ||
      !fs.existsSync(assetPath(userId, s.audioAssetId))
    ) {
      return fail("ASSET_FILE_NOT_FOUND")
    }

    const motion = PhiloMotionSchema.safeParse(s.motion)
    const tailFrames = s.tailFrames ?? DEFAULT_TAIL
    const sceneTransition = parseSceneTransition(s.transition)
    scenes.push({
      ...at,
      imageAssetId: s.imageAssetId,
      audioAssetId: s.audioAssetId,
      audioDurationMs: s.audioDurationMs,
      audioCues,
      durationInFrames: sceneFrames(s.audioDurationMs, tailFrames),
      narration,
      name: s.name ?? "",
      quotes: quotes.data,
      motion: motion.success ? motion.data : DEFAULT_MOTION,
      tailFrames,
      ...(sceneTransition !== null ? { transition: sceneTransition } : {}),
    })
  }

  if (video.musicAssetId && !fs.existsSync(assetPath(userId, video.musicAssetId))) {
    return { ok: false, error: { code: "ASSET_FILE_NOT_FOUND" } }
  }

  const outroAssetId =
    video.outroAssetId && fs.existsSync(assetPath(userId, video.outroAssetId)) ? video.outroAssetId : null
  const total = totalFrames(sceneFrameList(scenes, Boolean(outroAssetId)))
  const aspect: PhiloAspect = video.aspect === "16:9" ? "16:9" : "9:16"
  const { width, height } = philoDimensions(aspect)
  const videoTransition = parseTransition(video.transition)
  const manifestData: ManifestData = {
    pipeline: "philosophy",
    videoId,
    aspect,
    layout: parseLayout(video.layout),
    ...(videoTransition !== DEFAULT_TRANSITION ? { transition: videoTransition } : {}),
    width,
    height,
    fps: PHILO_FPS,
    totalFrames: total,
    totalDurationMs: Math.round((total / PHILO_FPS) * 1000),
    musicAssetId: video.musicAssetId,
    musicVolume: video.musicVolume,
    outroAssetId,
    scenes,
  }
  const snapshotHash = crypto
    .createHash("sha256")
    .update(JSON.stringify(manifestData))
    .digest("hex")
  return { ok: true, manifestData, snapshotHash }
}

/** Reuses the snapshot with the same hash, otherwise creates version + 1. */
export async function getOrCreatePhiloSnapshot(
  db: Db,
  userId: string,
  videoId: string
): Promise<
  | { ok: true; snapshot: StudioVideoSnapshot; createdNew: boolean }
  | { ok: false; error: PhiloSnapshotError | { code: "BUSY" } }
> {
  const execute = async (tx: Prisma.TransactionClient) => {
    const v = await validatePhiloSnapshot(tx, userId, videoId)
    if (!v.ok) return { ok: false, error: v.error } as const

    const existing = await tx.studioVideoSnapshot.findFirst({
      where: { videoId, snapshotHash: v.snapshotHash },
      orderBy: { version: "desc" },
    })
    if (existing) return { ok: true, snapshot: existing, createdNew: false } as const

    const latest = await tx.studioVideoSnapshot.findFirst({
      where: { videoId },
      orderBy: { version: "desc" },
      select: { version: true },
    })
    const version = (latest?.version ?? 0) + 1
    const manifest: PhiloSnapshotManifest = { ...v.manifestData, version }
    const snapshot = await tx.studioVideoSnapshot.create({
      data: {
        userId,
        videoId,
        version,
        snapshotHash: v.snapshotHash,
        aspect: manifest.aspect,
        width: manifest.width,
        height: manifest.height,
        fps: PHILO_FPS,
        totalFrames: manifest.totalFrames,
        totalDurationMs: manifest.totalDurationMs,
        manifest,
      },
    })
    return { ok: true, snapshot, createdNew: true } as const
  }

  if ("$transaction" in db && typeof (db as PrismaClient).$transaction === "function") {
    const r = await withVideoLock(db as PrismaClient, videoId, execute)
    if ("code" in r && r.code === "BUSY") return { ok: false, error: { code: "BUSY" } }
    return r as Awaited<ReturnType<typeof execute>>
  }
  return execute(db as Prisma.TransactionClient)
}
