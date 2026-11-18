import crypto from "node:crypto"
import fs from "node:fs"
import type { Prisma, PrismaClient, StudioVideoSnapshot } from "@/generated/prisma/client"
import { sceneClipState } from "./clips"
import { readMediaMetadata, type MediaMetadata } from "./media-metadata"
import { museVoiceText } from "./muse/voice-text"
import { isSceneAudioFresh } from "./philosophy/audio-hash"
import type { CitCue } from "./philosophy/cit-client"
import { buildScenePrompt } from "./prompt"
import type { DialogueLine } from "./script-schema"
import { assetPath, clipPath } from "./storage"
import { withVideoLock } from "./video-lock"

export const PRESET_CONFIG = {
  fps: 30,
  landscape: {
    width: 1280,
    height: 720,
  },
  portrait: {
    width: 720,
    height: 1280,
  },
} as const

export type SnapshotCaptionItem = {
  text: string
  startMs: number
  endMs: number
}

export type SnapshotSceneItem = {
  sceneId: string
  position: number
  duration: number
  durationInFrames: number
  clipId: string
  clipVersion: number
  clipWidth: number
  clipHeight: number
  dialogue: DialogueLine[]
  captions: SnapshotCaptionItem[]
  audioAssetId?: string | null
  audioOffsetMs?: number
}

export type SnapshotManifest = {
  version: number
  /** Absent means Muse. */
  pipeline?: "ai_muse"
  videoId: string
  subtitles: boolean
  aspect: "16:9" | "9:16"
  width: number
  height: number
  fps: number
  totalFrames: number
  totalDurationMs: number
  musicAssetId?: string | null
  musicVolume?: number
  scenes: SnapshotSceneItem[]
}

export type SnapshotValidationErrorCode =
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "NO_SCENES"
  | "SCENE_MISSING_CLIP"
  | "STALE_CLIP"
  | "CLIP_FILE_NOT_FOUND"
  | "CLIP_METADATA_UNREADABLE"
  | "NEEDS_AUDIO"
  | "ASSET_FILE_NOT_FOUND"

export type SnapshotValidationError = {
  code: SnapshotValidationErrorCode
  sceneId?: string
  position?: number
  clipId?: string
  reason?: string
}

export type ValidateSnapshotResult =
  | {
      ok: true
      manifestData: Omit<SnapshotManifest, "version">
      snapshotHash: string
    }
  | {
      ok: false
      error: SnapshotValidationError
    }

/**
 * Chuyển đổi dialogue kịch bản (giây) sang danh sách captions (mili giây) cho manifest.
 */
export function buildSceneCaptions(
  dialogue: Array<{ text: string; start: number; end: number }> | DialogueLine[] | undefined | null
): SnapshotCaptionItem[] {
  if (!Array.isArray(dialogue)) return []
  return dialogue
    .filter(
      (d) =>
        Boolean(d) &&
        typeof d.text === "string" &&
        typeof d.start === "number" &&
        typeof d.end === "number"
    )
    .map((d) => ({
      text: d.text,
      startMs: Math.round(d.start * 1000),
      endMs: Math.round(d.end * 1000),
    }))
}

/**
 * Chuẩn hóa một manifest cũ hoặc mới, đảm bảo các trường subtitles và captions luôn tồn tại
 * (fallback về false và [] nếu là manifest cũ tạo trước khi hỗ trợ phụ đề).
 */
export function normalizeSnapshotManifest(raw: unknown): SnapshotManifest {
  const m = (raw && typeof raw === "object" ? raw : {}) as Partial<SnapshotManifest>
  return {
    ...m,
    version: typeof m.version === "number" ? m.version : 1,
    videoId: typeof m.videoId === "string" ? m.videoId : "",
    subtitles: Boolean(m.subtitles),
    aspect: m.aspect === "9:16" ? "9:16" : "16:9",
    width: typeof m.width === "number" ? m.width : 1280,
    height: typeof m.height === "number" ? m.height : 720,
    fps: typeof m.fps === "number" ? m.fps : 30,
    totalFrames: typeof m.totalFrames === "number" ? m.totalFrames : 0,
    totalDurationMs: typeof m.totalDurationMs === "number" ? m.totalDurationMs : 0,
    musicAssetId: typeof m.musicAssetId === "string" ? m.musicAssetId : null,
    musicVolume:
      typeof m.musicVolume === "number" && Number.isFinite(m.musicVolume)
        ? m.musicVolume
        : 0.22,
    scenes: Array.isArray(m.scenes)
      ? m.scenes.map((s) => ({
          ...s,
          captions: Array.isArray(s.captions) ? s.captions : [],
          dialogue: Array.isArray(s.dialogue) ? s.dialogue : [],
          audioAssetId: typeof s.audioAssetId === "string" ? s.audioAssetId : (s.audioAssetId ?? null),
          audioOffsetMs: typeof s.audioOffsetMs === "number" ? s.audioOffsetMs : 0,
        }))
      : [],
  }
}

/**
 * Tính mã băm SHA-256 từ danh sách cảnh, clip, audio và trạng thái phụ đề được chọn để kiểm tra tính bất biến / thay đổi.
 */
export function computeSnapshotHash(
  aspect: string,
  scenes: Array<{
    sceneId: string
    position: number
    duration: number
    clipId: string
    clipVersion: number
    captions?: SnapshotCaptionItem[]
    audioAssetId?: string | null
    audioOffsetMs?: number
  }>,
  subtitles: boolean = false,
  musicAssetId: string | null = null,
  musicVolume: number = 0.22
): string {
  const payload = {
    aspect,
    subtitles: Boolean(subtitles),
    musicAssetId: musicAssetId ?? null,
    musicVolume:
      typeof musicVolume === "number" && Number.isFinite(musicVolume)
        ? musicVolume
        : 0.22,
    scenes: scenes.map((s) => ({
      sceneId: s.sceneId,
      position: s.position,
      duration: s.duration,
      clipId: s.clipId,
      clipVersion: s.clipVersion,
      audioAssetId: s.audioAssetId ?? null,
      audioOffsetMs: s.audioOffsetMs ?? 0,
      captions: (s.captions ?? []).map((c) => ({
        text: c.text,
        startMs: c.startMs,
        endMs: c.endMs,
      })),
    })),
  }
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex")
}

/**
 * Kiểm tra tính hợp lệ của video và các clip được chọn để sẵn sàng tạo snapshot:
 * - Kiểm tra quyền sở hữu video
 * - Kiểm tra video có ít nhất 1 cảnh
 * - Kiểm tra mọi cảnh đều có clip được chọn
 * - Kiểm tra clip không bị lỗi thời (stale prompt hoặc needsFix)
 * - Kiểm tra file video clip thực sự tồn tại trên ổ đĩa server
 * - Đo thời lượng và thông số media thực tế của file clip (không lấy thời lượng lý thuyết kịch bản)
 */
export async function validateSnapshotEligibility(
  db: PrismaClient | Prisma.TransactionClient,
  userId: string,
  videoId: string,
  metadataReader: (filePath: string) => Promise<MediaMetadata> = readMediaMetadata
): Promise<ValidateSnapshotResult> {
  const video = await db.studioVideo.findFirst({
    where: { id: videoId, userId },
    include: {
      scenes: {
        orderBy: { position: "asc" },
        include: {
          selectedClip: true,
        },
      },
    },
  })

  if (!video) {
    return { ok: false, error: { code: "NOT_FOUND" } }
  }

  if (video.scenes.length === 0) {
    return {
      ok: false,
      error: { code: "NO_SCENES", reason: "Video has no scenes" },
    }
  }

  if (video.musicAssetId && !fs.existsSync(assetPath(userId, video.musicAssetId))) {
    return { ok: false, error: { code: "ASSET_FILE_NOT_FOUND" } }
  }

  const libraryItems = await db.studioLibraryItem.findMany({
    where: { userId },
  })
  const itemMap = new Map(libraryItems.map((item) => [item.id, item]))

  const language = video.language === "en" ? "en" : "vi"
  const aspect = video.aspect === "9:16" ? "9:16" : "16:9"
  const subtitles = Boolean(video.museSubtitles)
  const fps = PRESET_CONFIG.fps
  const dimensions =
    aspect === "9:16" ? PRESET_CONFIG.portrait : PRESET_CONFIG.landscape

  const validatedScenes: SnapshotSceneItem[] = []
  let totalFrames = 0

  for (const [index, scene] of video.scenes.entries()) {
    if (!scene.selectedClipId || !scene.selectedClip) {
      return {
        ok: false,
        error: {
          code: "SCENE_MISSING_CLIP",
          sceneId: scene.id,
          position: scene.position,
          reason: `Scene ${scene.position} has no selected clip`,
        },
      }
    }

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

    let captions = buildSceneCaptions(dialogue)
    let audioAssetId: string | null = null
    let audioOffsetMs = 0

    if (video.museVoiceMerge) {
      const voiceText = museVoiceText(dialogue)
      if (voiceText.length > 0) {
        const fresh = isSceneAudioFresh(
          { narration: voiceText, audioAssetId: scene.audioAssetId, audioTextHash: scene.audioTextHash },
          video
        )
        if (!fresh) {
          return {
            ok: false,
            error: {
              code: "NEEDS_AUDIO",
              sceneId: scene.id,
              position: scene.position,
              reason: `Scene ${scene.position} has voice text but missing or stale audio`,
            },
          }
        }

        audioAssetId = scene.audioAssetId ?? null
        audioOffsetMs =
          dialogue.length > 0 && typeof dialogue[0].start === "number"
            ? Math.round(dialogue[0].start * 1000)
            : 0

        if (Array.isArray(scene.audioCues)) {
          const cues = scene.audioCues as unknown as CitCue[]
          captions = cues.map((cue) => ({
            text: cue.text,
            startMs: Math.round(cue.start * 1000) + audioOffsetMs,
            endMs: Math.round(cue.end * 1000) + audioOffsetMs,
          }))
        } else {
          captions = []
        }
      }
    }

    const currentPrompt = buildScenePrompt({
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

    const clipState = sceneClipState(
      { needsFix: scene.needsFix },
      scene.selectedClip,
      currentPrompt
    )

    if (clipState !== "ok") {
      return {
        ok: false,
        error: {
          code: "STALE_CLIP",
          sceneId: scene.id,
          position: scene.position,
          clipId: scene.selectedClip.id,
          reason:
            clipState === "needs_fix"
              ? `Scene ${scene.position} is marked as needs fix`
              : `Scene ${scene.position} clip prompt is stale`,
        },
      }
    }

    const filePath = clipPath(
      userId,
      videoId,
      scene.id,
      scene.selectedClip.version
    )

    if (!fs.existsSync(filePath)) {
      return {
        ok: false,
        error: {
          code: "CLIP_FILE_NOT_FOUND",
          sceneId: scene.id,
          position: scene.position,
          clipId: scene.selectedClip.id,
          reason: `Clip file for scene ${scene.position} does not exist on disk`,
        },
      }
    }

    let measuredDurationSec: number
    try {
      const meta = await metadataReader(filePath)
      if (
        !meta ||
        typeof meta.durationInSeconds !== "number" ||
        isNaN(meta.durationInSeconds) ||
        meta.durationInSeconds <= 0
      ) {
        return {
          ok: false,
          error: {
            code: "CLIP_METADATA_UNREADABLE",
            sceneId: scene.id,
            position: scene.position,
            clipId: scene.selectedClip.id,
            reason: `Clip file for scene ${scene.position} has unreadable or non-positive duration`,
          },
        }
      }
      measuredDurationSec = meta.durationInSeconds
    } catch (err: unknown) {
      return {
        ok: false,
        error: {
          code: "CLIP_METADATA_UNREADABLE",
          sceneId: scene.id,
          position: scene.position,
          clipId: scene.selectedClip.id,
          reason: `Failed to read video metadata from clip file for scene ${scene.position}: ${err instanceof Error ? err.message : String(err)}`,
        },
      }
    }

    const durationInFrames = Math.round(measuredDurationSec * fps)
    totalFrames += durationInFrames

    validatedScenes.push({
      sceneId: scene.id,
      position: scene.position,
      duration: measuredDurationSec,
      durationInFrames,
      clipId: scene.selectedClip.id,
      clipVersion: scene.selectedClip.version,
      clipWidth: scene.selectedClip.width,
      clipHeight: scene.selectedClip.height,
      dialogue,
      captions,
      audioAssetId,
      audioOffsetMs,
    })
  }

  const snapshotHash = computeSnapshotHash(
    aspect,
    validatedScenes.map((s) => ({
      sceneId: s.sceneId,
      position: s.position,
      duration: s.duration,
      clipId: s.clipId,
      clipVersion: s.clipVersion,
      captions: s.captions,
      audioAssetId: s.audioAssetId,
      audioOffsetMs: s.audioOffsetMs,
    })),
    subtitles,
    video.musicAssetId,
    video.musicVolume
  )

  const totalDurationMs = Math.round((totalFrames / fps) * 1000)

  return {
    ok: true,
    snapshotHash,
    manifestData: {
      videoId,
      subtitles,
      aspect,
      width: dimensions.width,
      height: dimensions.height,
      fps,
      totalFrames,
      totalDurationMs,
      musicAssetId: video.musicAssetId,
      musicVolume: video.musicVolume,
      scenes: validatedScenes,
    },
  }
}

/**
 * Lấy snapshot hiện có khớp hash hoặc tạo snapshot mới bất biến với số version tăng dần.
 * Hỗ trợ nhận cả PrismaClient gốc (tự bọc với withVideoLock) hoặc TransactionClient (tận dụng transaction và khóa có sẵn của caller).
 */
export async function getOrCreateSnapshot(
  db: PrismaClient | Prisma.TransactionClient,
  userId: string,
  videoId: string,
  options?: { metadataReader?: (filePath: string) => Promise<MediaMetadata> }
): Promise<
  | { ok: true; snapshot: StudioVideoSnapshot; createdNew: boolean }
  | { ok: false; error: SnapshotValidationError | { code: "BUSY" } }
> {
  const execute = async (tx: Prisma.TransactionClient) => {
    const validated = await validateSnapshotEligibility(
      tx,
      userId,
      videoId,
      options?.metadataReader
    )
    if (!validated.ok) {
      return { ok: false, error: validated.error } as const
    }

    const existing = await tx.studioVideoSnapshot.findFirst({
      where: {
        videoId,
        snapshotHash: validated.snapshotHash,
      },
      orderBy: { version: "desc" },
    })

    if (existing) {
      return { ok: true, snapshot: existing, createdNew: false } as const
    }

    const latest = await tx.studioVideoSnapshot.findFirst({
      where: { videoId },
      orderBy: { version: "desc" },
      select: { version: true },
    })
    const nextVersion = (latest?.version ?? 0) + 1

    const fullManifest: SnapshotManifest = {
      ...validated.manifestData,
      version: nextVersion,
    }

    const newSnapshot = await tx.studioVideoSnapshot.create({
      data: {
        userId,
        videoId,
        version: nextVersion,
        snapshotHash: validated.snapshotHash,
        aspect: validated.manifestData.aspect,
        width: validated.manifestData.width,
        height: validated.manifestData.height,
        fps: validated.manifestData.fps,
        totalFrames: validated.manifestData.totalFrames,
        totalDurationMs: validated.manifestData.totalDurationMs,
        manifest: fullManifest,
      },
    })

    return { ok: true, snapshot: newSnapshot, createdNew: true } as const
  }

  if ("$transaction" in db && typeof (db as PrismaClient).$transaction === "function") {
    const lockResult = await withVideoLock(db as PrismaClient, videoId, execute)
    if (!lockResult.ok) {
      if ("code" in lockResult && lockResult.code === "BUSY") {
        return { ok: false, error: { code: "BUSY" } }
      }
      return { ok: false, error: (lockResult as { error: SnapshotValidationError }).error }
    }
    return lockResult
  }

  // Caller is already inside an active transaction and holding advisory lock
  return await execute(db as Prisma.TransactionClient)
}
