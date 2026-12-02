"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import type { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { getStudioUser } from "../access"
import { deleteAssetFileAndRecord, saveAudioAsset, saveImageAsset } from "../assets"
import { pushImageHistory } from "./image-history"
import { withVideoLock } from "../video-lock"
import { TRANSITION_IDS, type TransitionId } from "../remotion/transitions"
import {
  PhiloMotionSchema,
  StoredQuoteSchema,
  TiktokCaptionSchema,
  type PhiloMeta,
} from "./script-schema"

type Fail = { ok: false; code: string }
export type MediaResult = { ok: true } | Fail
type Tx = Prisma.TransactionClient

const PatchSchema = z
  .object({
    name: z.string().max(200),
    narration: z.string().max(5000),
    visual: z.string().max(2000),
    motion: PhiloMotionSchema,
    tailFrames: z.number().int().min(0).max(300),
    quotes: z.array(StoredQuoteSchema).max(20),
  })
  .partial()
  .strict()

const MetaSchema = z.object({
  title: z.string().max(70),
  tiktok: TiktokCaptionSchema,
  visualMoodId: z.string().max(100).optional(),
  visualPresetId: z.string().max(100).optional(),
})

export type PhiloScenePatch = z.infer<typeof PatchSchema>

const VALID_TRANSITIONS: ReadonlySet<string> = new Set(TRANSITION_IDS)

function isValidTransition(v: unknown): v is TransitionId {
  return typeof v === "string" && VALID_TRANSITIONS.has(v)
}

/**
 * Auth + ownership + pipeline check, then run `fn` under the video lock.
 * Assets to delete are returned by `fn` and removed after the transaction commits.
 */
async function run(
  videoId: string,
  fn: (tx: Tx, ctx: { userId: string; video: { id: string; musicAssetId: string | null } }) => Promise<
    ({ ok: true; drop?: string[] } & Record<string, unknown>) | Fail
  >,
  allowedPipelines: string[] = ["philosophy"]
): Promise<({ ok: true } & Record<string, unknown>) | Fail> {
  const user = await getStudioUser()
  if (!user) return { ok: false, code: "FORBIDDEN" }
  if (!videoId || typeof videoId !== "string") return { ok: false, code: "NOT_FOUND" }

  const video = await prisma.studioVideo.findFirst({ where: { id: videoId, userId: user.id } })
  if (!video) return { ok: false, code: "NOT_FOUND" }
  if (!allowedPipelines.includes(video.pipeline)) {
    return { ok: false, code: "WRONG_PIPELINE" }
  }

  const res = await withVideoLock(prisma, video.id, async (tx) => {
    const busy = await tx.studioJob.findFirst({
      where: { videoId: video.id, status: { in: ["queued", "running"] } },
      select: { id: true },
    })
    if (busy) return { ok: false, code: "BUSY" } as Fail
    // Re-read inside the lock so a concurrent music change is seen.
    const fresh = await tx.studioVideo.findUnique({
      where: { id: video.id },
      select: { id: true, musicAssetId: true },
    })
    if (!fresh) return { ok: false, code: "NOT_FOUND" } as Fail
    const out = await fn(tx, { userId: user.id, video: fresh })
    // Sửa gì cũng lùi về "Đang sửa" (render lại xong mới Done).
    if (out.ok) await tx.studioVideo.updateMany({ where: { id: video.id, status: "awaiting_review" }, data: { status: "editing" } })
    return out
  })

  if (!res.ok) return res as Fail
  const { drop = [], ...out } = res as { ok: true; drop?: string[] }
  for (const id of drop) await deleteAssetFileAndRecord(user.id, id)
  revalidatePath(`/youtube/videos/${video.id}`)
  return out
}

function fileFrom(formData: FormData): File | null {
  const f = formData?.get?.("file")
  return f instanceof File && f.size > 0 ? f : null
}

/** Saves a new asset; if `then` fails the new file is removed again. */
async function replaceAsset<R>(
  userId: string,
  save: () => Promise<{ ok: true; assetId: string } | { ok: false; code: string }>,
  then: (assetId: string) => Promise<R>
): Promise<R | Fail> {
  const saved = await save()
  if (!saved.ok) return { ok: false, code: saved.code === "TOO_LARGE" ? "FILE_TOO_LARGE" : saved.code }
  try {
    return await then(saved.assetId)
  } catch (e) {
    await deleteAssetFileAndRecord(userId, saved.assetId)
    throw e
  }
}

async function setSceneImage(videoId: string, sceneId: string, bytes: Uint8Array): Promise<MediaResult> {
  return run(videoId, async (tx, { userId }) => {
    const scene = await tx.studioScene.findFirst({ where: { id: sceneId, videoId } })
    if (!scene) return { ok: false, code: "NOT_FOUND" }
    return replaceAsset(
      userId,
      () => saveImageAsset(userId, bytes),
      async (assetId) => {
        await tx.studioScene.update({ where: { id: scene.id }, data: { imageAssetId: assetId, imageStyleKey: null, imagePrompt: null } })
        const drop = scene.imageAssetId ? await pushImageHistory(tx, scene.id, scene.imageAssetId, scene.imageStyleKey, scene.imagePrompt) : []
        return { ok: true as const, drop }
      }
    )
  })
}

export async function uploadSceneImageAction(
  videoId: string,
  sceneId: string,
  formData: FormData
): Promise<MediaResult> {
  const file = fileFrom(formData)
  if (!file) return { ok: false, code: "INVALID_IMAGE" }
  return setSceneImage(videoId, sceneId, new Uint8Array(await file.arrayBuffer()))
}

export async function uploadOutroImageAction(videoId: string, formData: FormData): Promise<MediaResult> {
  const file = fileFrom(formData)
  if (!file) return { ok: false, code: "INVALID_IMAGE" }
  const bytes = new Uint8Array(await file.arrayBuffer())
  return run(videoId, async (tx, { userId, video }) =>
    replaceAsset(
      userId,
      () => saveImageAsset(userId, bytes),
      async (assetId) => {
        const old = await tx.studioVideo.findUnique({ where: { id: video.id }, select: { outroAssetId: true } })
        await tx.studioVideo.update({ where: { id: video.id }, data: { outroAssetId: assetId, outroEnabled: true } })
        return { ok: true as const, drop: old?.outroAssetId ? [old.outroAssetId] : [] }
      }
    )
  )
}

export async function setMusicVolumeAction(videoId: string, volume: number): Promise<MediaResult> {
  if (typeof volume !== "number" || !Number.isFinite(volume) || volume < 0 || volume > 1) return { ok: false, code: "INVALID" }
  return run(videoId, async (tx, { video }) => {
    await tx.studioVideo.update({ where: { id: video.id }, data: { musicVolume: volume } })
    return { ok: true as const, drop: [] }
  })
}

/** Tắt = xóa cảnh kết (và ảnh), video không còn cảnh thương hiệu; bật lại để tạo hoặc tải ảnh mới. */
export async function setOutroEnabledAction(videoId: string, enabled: boolean): Promise<MediaResult> {
  if (typeof enabled !== "boolean") return { ok: false, code: "INVALID" }
  return run(videoId, async (tx, { video }) => {
    const old = await tx.studioVideo.findUnique({ where: { id: video.id }, select: { outroAssetId: true } })
    await tx.studioVideo.update({
      where: { id: video.id },
      data: enabled ? { outroEnabled: true } : { outroEnabled: false, outroAssetId: null },
    })
    return { ok: true as const, drop: !enabled && old?.outroAssetId ? [old.outroAssetId] : [] }
  })
}

/** Đưa một ảnh cũ trong lịch sử về làm ảnh hiện tại; ảnh hiện tại đi vào lịch sử (hoán đổi, không mất ảnh nào). */
export async function restoreSceneImageAction(
  videoId: string,
  sceneId: string,
  historyId: string
): Promise<MediaResult> {
  if (!historyId || typeof historyId !== "string") return { ok: false, code: "NOT_FOUND" }
  return run(videoId, async (tx) => {
    const scene = await tx.studioScene.findFirst({ where: { id: sceneId, videoId } })
    const entry = scene && (await tx.studioSceneImage.findFirst({ where: { id: historyId, sceneId } }))
    if (!scene || !entry) return { ok: false, code: "NOT_FOUND" }
    await tx.studioSceneImage.delete({ where: { id: entry.id } })
    await tx.studioScene.update({
      where: { id: scene.id },
      data: { imageAssetId: entry.assetId, imageStyleKey: entry.styleKey, imagePrompt: entry.prompt },
    })
    const drop = scene.imageAssetId ? await pushImageHistory(tx, scene.id, scene.imageAssetId, scene.imageStyleKey, scene.imagePrompt) : []
    return { ok: true as const, drop }
  })
}

export async function uploadMusicAction(videoId: string, formData: FormData): Promise<MediaResult> {
  const file = fileFrom(formData)
  if (!file) return { ok: false, code: "INVALID_AUDIO" }
  // Reject before reading the body into memory.
  if (file.size > 20 * 1024 * 1024) return { ok: false, code: "FILE_TOO_LARGE" }
  const bytes = new Uint8Array(await file.arrayBuffer())
  return run(videoId, async (tx, { userId, video }) =>
    replaceAsset(
      userId,
      () => saveAudioAsset(userId, bytes),
      async (assetId) => {
        await tx.studioVideo.update({ where: { id: video.id }, data: { musicAssetId: assetId } })
        return { ok: true as const, drop: video.musicAssetId ? [video.musicAssetId] : [] }
      }
    )
  )
}

/** Chọn nhạc có sẵn: sao chép thành asset riêng của video (xóa nhạc video không đụng tới thư viện). */
export async function selectMusicTrackAction(videoId: string, trackId: string): Promise<MediaResult> {
  if (!trackId || typeof trackId !== "string") return { ok: false, code: "INVALID" }
  const track = await prisma.studioMusicTrack.findUnique({ where: { id: trackId }, select: { data: true } })
  if (!track) return { ok: false, code: "NOT_FOUND" }
  const bytes = new Uint8Array(track.data)
  return run(videoId, async (tx, { userId, video }) =>
    replaceAsset(
      userId,
      () => saveAudioAsset(userId, bytes),
      async (assetId) => {
        await tx.studioVideo.update({ where: { id: video.id }, data: { musicAssetId: assetId } })
        return { ok: true as const, drop: video.musicAssetId ? [video.musicAssetId] : [] }
      }
    )
  )
}

export async function removeMusicAction(videoId: string): Promise<MediaResult> {
  return run(videoId, async (tx, { video }) => {
    await tx.studioVideo.update({ where: { id: video.id }, data: { musicAssetId: null } })
    return { ok: true as const, drop: video.musicAssetId ? [video.musicAssetId] : [] }
  })
}

export async function updatePhiloSceneAction(
  videoId: string,
  sceneId: string,
  patch: PhiloScenePatch
): Promise<MediaResult> {
  const parsed = PatchSchema.safeParse(patch)
  if (!parsed.success) return { ok: false, code: "INVALID" }
  const { motion, quotes, ...rest } = parsed.data
  return run(videoId, async (tx) => {
    const scene = await tx.studioScene.findFirst({ where: { id: sceneId, videoId } })
    if (!scene) return { ok: false, code: "NOT_FOUND" }
    await tx.studioScene.update({
      where: { id: scene.id },
      data: {
        ...rest,
        ...(motion ? { motion: motion as Prisma.InputJsonValue } : {}),
        ...(quotes ? { quotes: quotes as Prisma.InputJsonValue } : {}),
      },
    })
    return { ok: true as const }
  })
}

export async function reorderPhiloScenesAction(
  videoId: string,
  sceneIds: string[]
): Promise<MediaResult> {
  return run(videoId, async (tx) => {
    const scenes = await tx.studioScene.findMany({ where: { videoId }, select: { id: true } })
    const have = new Set(scenes.map((s) => s.id))
    if (
      !Array.isArray(sceneIds) ||
      sceneIds.length !== have.size ||
      new Set(sceneIds).size !== have.size ||
      !sceneIds.every((id) => have.has(id))
    ) {
      return { ok: false, code: "INVALID" }
    }
    for (let i = 0; i < sceneIds.length; i++) {
      await tx.studioScene.update({ where: { id: sceneIds[i] }, data: { position: i } })
    }
    return { ok: true as const }
  })
}

export async function addPhiloSceneAction(
  videoId: string,
  afterPosition: number
): Promise<MediaResult | { ok: true; sceneId: string }> {
  if (!Number.isInteger(afterPosition) || afterPosition < -1) return { ok: false, code: "INVALID" }
  return run(videoId, async (tx) => {
    await tx.studioScene.updateMany({
      where: { videoId, position: { gt: afterPosition } },
      data: { position: { increment: 1 } },
    })
    const created = await tx.studioScene.create({
      data: {
        videoId,
        position: afterPosition + 1,
        action: "",
        characterIds: [],
        dialogue: [],
        name: "",
        narration: "",
        visual: "",
        quotes: [],
        motion: { zoom: [1, 1.08], pan: "none", tick: false },
      },
    })
    return { ok: true as const, sceneId: created.id }
  })
}

export async function deletePhiloSceneAction(
  videoId: string,
  sceneId: string
): Promise<MediaResult> {
  return run(videoId, async (tx) => {
    const scene = await tx.studioScene.findFirst({ where: { id: sceneId, videoId } })
    if (!scene) return { ok: false, code: "NOT_FOUND" }
    const history = await tx.studioSceneImage.findMany({ where: { sceneId: scene.id }, select: { assetId: true } })
    await tx.studioScene.delete({ where: { id: scene.id } })
    const rest = await tx.studioScene.findMany({
      where: { videoId },
      orderBy: { position: "asc" },
      select: { id: true },
    })
    for (let i = 0; i < rest.length; i++) {
      await tx.studioScene.update({ where: { id: rest[i].id }, data: { position: i } })
    }
    const drop = [scene.imageAssetId, scene.audioAssetId, ...history.map((h) => h.assetId)].filter((x): x is string => Boolean(x))
    return { ok: true as const, drop }
  })
}

export async function updatePhiloMetaAction(videoId: string, meta: PhiloMeta): Promise<MediaResult> {
  const parsed = MetaSchema.safeParse(meta)
  if (!parsed.success) return { ok: false, code: "INVALID" }
  return run(videoId, async (tx, { video }) => {
    // Giữ gợi ý nhạc đã có: form sửa caption không chứa trường này.
    const cur = await tx.studioVideo.findUnique({ where: { id: video.id }, select: { philoMeta: true } })
    const old = cur?.philoMeta as PhiloMeta | null
    const music = old?.music
    const rawOutput = old?.rawOutput
    await tx.studioVideo.update({
      where: { id: video.id },
      data: { philoMeta: { ...parsed.data, ...(music ? { music } : {}), ...(rawOutput ? { rawOutput } : {}) } as Prisma.InputJsonValue },
    })
    return { ok: true as const }
  })
}

/** Lưu mood/preset định hướng ở cấp video; preset đồng thời chọn style mà nó tham chiếu. */
export async function setVisualDirectionAction(
  videoId: string,
  input: { moodId?: string | null; presetId?: string | null },
): Promise<MediaResult> {
  if (input.moodId !== undefined && input.moodId !== null && (typeof input.moodId !== "string" || input.moodId.length > 100)) return { ok: false, code: "INVALID" }
  if (input.presetId !== undefined && input.presetId !== null && (typeof input.presetId !== "string" || input.presetId.length > 100)) return { ok: false, code: "INVALID" }
  return run(videoId, async (tx, { video }) => {
    const [mood, preset, current] = await Promise.all([
      input.moodId ? tx.studioVisualMood.findFirst({ where: { id: input.moodId, isActive: true }, select: { id: true } }) : null,
      input.presetId
        ? tx.studioVisualCombinationPreset.findFirst({ where: { id: input.presetId, isActive: true }, select: { id: true, moodId: true, styleId: true } })
        : null,
      tx.studioVideo.findUnique({ where: { id: video.id }, select: { styleId: true, visualMoodId: true, visualPresetId: true } }),
    ])
    if (input.moodId && !mood) return { ok: false, code: "NOT_FOUND" }
    if (input.presetId && !preset) return { ok: false, code: "NOT_FOUND" }
    const visualMoodId = input.presetId ? preset!.moodId : input.moodId === undefined ? current?.visualMoodId : input.moodId
    const visualPresetId = input.presetId === undefined ? current?.visualPresetId : input.presetId
    await tx.studioVideo.update({
      where: { id: video.id },
      data: {
        styleId: preset?.styleId ?? current?.styleId ?? null,
        visualMoodId: visualMoodId ?? null,
        visualPresetId: visualPresetId ?? null,
      },
    })
    return { ok: true as const }
  })
}

/** Scene-level visual direction; null preset/mood means inherit the video's direction. */
export async function setSceneVisualDirectionAction(
  videoId: string,
  sceneId: string,
  input: { moodId?: string | null; presetId?: string | null },
): Promise<MediaResult> {
  if (input.moodId !== undefined && input.moodId !== null && (typeof input.moodId !== "string" || input.moodId.length > 100)) return { ok: false, code: "INVALID" }
  if (input.presetId !== undefined && input.presetId !== null && (typeof input.presetId !== "string" || input.presetId.length > 100)) return { ok: false, code: "INVALID" }
  return run(videoId, async (tx, { video }) => {
    const [scene, mood, preset] = await Promise.all([
      tx.studioScene.findFirst({ where: { id: sceneId, videoId: video.id }, select: { id: true, visualMoodId: true, visualPresetId: true, styleId: true } }),
      input.moodId ? tx.studioVisualMood.findFirst({ where: { id: input.moodId, isActive: true }, select: { id: true } }) : null,
      input.presetId ? tx.studioVisualCombinationPreset.findFirst({ where: { id: input.presetId, isActive: true }, select: { id: true, moodId: true, styleId: true } }) : null,
    ])
    if (!scene) return { ok: false, code: "NOT_FOUND" }
    if (input.moodId && !mood) return { ok: false, code: "NOT_FOUND" }
    if (input.presetId && !preset) return { ok: false, code: "NOT_FOUND" }
    const visualMoodId = input.presetId ? preset!.moodId : input.moodId === undefined ? scene.visualMoodId : input.moodId
    const visualPresetId = input.presetId === undefined ? scene.visualPresetId : input.presetId
    await tx.studioScene.update({
      where: { id: scene.id },
      data: {
        styleId: preset?.styleId ?? scene.styleId,
        visualMoodId: visualMoodId ?? null,
        visualPresetId: visualPresetId ?? null,
      },
    })
    return { ok: true as const }
  })
}

/** Đổi giọng đọc của video. Audio cũ tự thành "cần đọc lại" vì hash có cả giọng. */
export async function setPhiloVoiceAction(videoId: string, voiceId: string, speed?: number): Promise<MediaResult> {
  if (typeof voiceId !== "string" || !voiceId || voiceId.length > 200) return { ok: false, code: "INVALID" }
  if (speed !== undefined && !(Number.isFinite(speed) && speed >= 0.5 && speed <= 2)) return { ok: false, code: "INVALID" }
  return run(
    videoId,
    async (tx, { video, userId }) => {
      const [voice, cur] = await Promise.all([
        tx.studioVoice.findUnique({ where: { id: voiceId }, select: { language: true, engine: true } }),
        tx.studioVideo.findUnique({ where: { id: video.id }, select: { language: true, voiceSpeed: true, voiceId: true } }),
      ])
      if (!voice || !cur) return { ok: false, code: "NOT_FOUND" }
      if (voice.language !== cur.language) return { ok: false, code: "VOICE_LANGUAGE_MISMATCH" }
      if (cur.voiceId !== voiceId) {
        const pref = await tx.studioVoicePreference.findUnique({ where: { userId }, select: { enabledVoiceIds: true, enabledVoiceEngines: true } })
        if (!pref?.enabledVoiceIds.includes(voiceId) || !pref.enabledVoiceEngines.includes(voice.engine)) return { ok: false, code: "INVALID" }
      }
      await tx.studioVideo.update({ where: { id: video.id }, data: { voiceId, voiceSpeed: speed ?? cur.voiceSpeed ?? 1 } })
      return { ok: true as const }
    },
    ["philosophy", "ai_muse"]
  )
}

/** Chọn style ảnh mặc định của video; applyToAll xóa style riêng của từng cảnh để mọi cảnh dùng style này. */
export async function setVideoStyleAction(videoId: string, styleId: string | null, applyToAll = false): Promise<MediaResult> {
  if (styleId !== null && (typeof styleId !== "string" || !styleId || styleId.length > 100)) return { ok: false, code: "INVALID" }
  return run(videoId, async (tx, { video }) => {
    if (styleId && !(await tx.studioStylePreset.findFirst({ where: { id: styleId, isActive: true }, select: { id: true } }))) {
      return { ok: false, code: "NOT_FOUND" }
    }
    await tx.studioVideo.update({ where: { id: video.id }, data: { styleId } })
    if (applyToAll) await tx.studioScene.updateMany({ where: { videoId: video.id }, data: { styleId: null } })
    return { ok: true as const }
  })
}

export async function setVideoLayoutAction(videoId: string, layout: string): Promise<MediaResult> {
  if (layout !== "fullbleed" && layout !== "framed") return { ok: false, code: "INVALID" }
  return run(videoId, async (tx, { video }) => {
    await tx.studioVideo.update({ where: { id: video.id }, data: { layout } })
    return { ok: true as const }
  })
}

/** Chọn kiểu chuyển cảnh mặc định cho toàn bộ video. */
export async function setVideoTransitionAction(videoId: string, transition: string): Promise<MediaResult> {
  if (!isValidTransition(transition)) return { ok: false, code: "INVALID" }
  return run(videoId, async (tx, { video }) => {
    await tx.studioVideo.update({ where: { id: video.id }, data: { transition } })
    return { ok: true as const }
  })
}

/** Style riêng cho một cảnh; null = theo style của video. */
export async function setSceneStyleAction(videoId: string, sceneId: string, styleId: string | null): Promise<MediaResult> {
  if (styleId !== null && (typeof styleId !== "string" || !styleId || styleId.length > 100)) return { ok: false, code: "INVALID" }
  return run(videoId, async (tx, { video }) => {
    if (styleId && !(await tx.studioStylePreset.findFirst({ where: { id: styleId, isActive: true }, select: { id: true } }))) {
      return { ok: false, code: "NOT_FOUND" }
    }
    const res = await tx.studioScene.updateMany({ where: { id: sceneId, videoId: video.id }, data: { styleId, ...(styleId === null ? { visualMoodId: null, visualPresetId: null } : {}) } })
    return res.count === 0 ? { ok: false, code: "NOT_FOUND" } : { ok: true as const }
  })
}

/** Kiểu chuyển cảnh riêng cho một cảnh; null = theo kiểu của video. */
export async function setSceneTransitionAction(
  videoId: string,
  sceneId: string,
  transition: string | null,
): Promise<MediaResult> {
  if (transition !== null && !isValidTransition(transition)) return { ok: false, code: "INVALID" }
  return run(videoId, async (tx, { video }) => {
    if (!sceneId || typeof sceneId !== "string") return { ok: false, code: "NOT_FOUND" }
    const res = await tx.studioScene.updateMany({ where: { id: sceneId, videoId: video.id }, data: { transition } })
    return res.count === 0 ? { ok: false, code: "NOT_FOUND" } : { ok: true as const }
  })
}
