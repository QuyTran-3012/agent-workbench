"use server"

import { revalidatePath } from "next/cache"
import type { Prisma } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { requireStudioUser } from "../access"
import { deleteAssetFileAndRecord, saveAudioAsset } from "../assets"
import { withVideoLock } from "../video-lock"

type Fail = { ok: false; code: string }
export type MuseMusicResult = { ok: true } | Fail
type Tx = Prisma.TransactionClient

export function validateMusicVolume(volume: unknown): { ok: true; volume: number } | { ok: false; code: "INVALID" } {
  if (typeof volume !== "number" || !Number.isFinite(volume) || volume < 0 || volume > 1) {
    return { ok: false, code: "INVALID" }
  }
  return { ok: true, volume }
}

function fileFrom(formData: FormData): File | null {
  const f = formData?.get?.("file")
  return f instanceof File && f.size > 0 ? f : null
}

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

/**
 * Auth + ownership + ai_muse pipeline check + busy checks under video lock.
 */
async function run(
  videoId: string,
  fn: (tx: Tx, ctx: { userId: string; video: { id: string; musicAssetId: string | null } }) => Promise<
    ({ ok: true; drop?: string[] } & Record<string, unknown>) | Fail
  >
): Promise<({ ok: true } & Record<string, unknown>) | Fail> {
  if (!videoId || typeof videoId !== "string") return { ok: false, code: "NOT_FOUND" }
  const user = await requireStudioUser()

  const res = await withVideoLock(prisma, videoId, async (tx) => {
    const video = await tx.studioVideo.findFirst({
      where: { id: videoId, userId: user.id },
      select: { id: true, pipeline: true, status: true, musicAssetId: true },
    })
    if (!video) return { ok: false, code: "NOT_FOUND" } as Fail
    if (video.pipeline !== "ai_muse") {
      return { ok: false, code: "FORBIDDEN" } as Fail
    }
    if (video.status === "generating_clips") {
      return { ok: false, code: "BUSY" } as Fail
    }

    const busyJob = await tx.studioJob.findFirst({
      where: {
        videoId: video.id,
        userId: user.id,
        status: { in: ["queued", "running"] },
      },
      select: { id: true },
    })
    if (busyJob) {
      return { ok: false, code: "BUSY" } as Fail
    }

    const busyRender = await tx.studioDemoRender.findFirst({
      where: {
        videoId: video.id,
        userId: user.id,
        status: { in: ["queued", "rendering"] },
      },
      select: { id: true },
    })
    if (busyRender) {
      return { ok: false, code: "BUSY" } as Fail
    }

    return await fn(tx, { userId: user.id, video: { id: video.id, musicAssetId: video.musicAssetId } })
  })

  if (!res.ok) return res as Fail
  const { drop = [], ...out } = res as { ok: true; drop?: string[] }
  for (const id of drop) {
    await deleteAssetFileAndRecord(user.id, id)
  }
  revalidatePath(`/youtube/videos/${videoId}`)
  revalidatePath("/youtube")
  return out
}

export async function uploadMuseMusicAction(videoId: string, formData: FormData): Promise<MuseMusicResult> {
  const file = fileFrom(formData)
  if (!file) return { ok: false, code: "INVALID_AUDIO" }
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

export async function selectMuseMusicTrackAction(videoId: string, trackId: string): Promise<MuseMusicResult> {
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

export async function removeMuseMusicAction(videoId: string): Promise<MuseMusicResult> {
  return run(videoId, async (tx, { video }) => {
    await tx.studioVideo.update({ where: { id: video.id }, data: { musicAssetId: null } })
    return { ok: true as const, drop: video.musicAssetId ? [video.musicAssetId] : [] }
  })
}

export async function setMuseMusicVolumeAction(videoId: string, volume: number): Promise<MuseMusicResult> {
  const valid = validateMusicVolume(volume)
  if (!valid.ok) return { ok: false, code: "INVALID" }
  return run(videoId, async (tx, { video }) => {
    await tx.studioVideo.update({ where: { id: video.id }, data: { musicVolume: valid.volume } })
    return { ok: true as const, drop: [] }
  })
}
