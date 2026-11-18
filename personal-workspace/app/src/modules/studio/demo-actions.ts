"use server"

import fs from "node:fs/promises"
import path from "node:path"
import { revalidatePath } from "next/cache"
import type { PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"
import { getStudioUser } from "./access"
import { enqueueJob } from "./jobs"
import { audioOffsetMsToFrames } from "./remotion/muse-captions"
import {
  getOrCreateSnapshot,
  validateSnapshotEligibility,
  type SnapshotValidationError,
} from "./snapshot"
import { getOrCreatePhiloSnapshot, type PhiloSnapshotError } from "./philosophy/snapshot"
import { storageRoot } from "./storage"
import { withVideoLock } from "./video-lock"
import { requirePipeline } from "./videos"

export type RequestDemoRenderResult =
  | {
      ok: true
      jobId: string
      demoRenderId: string
      snapshotVersion: number
    }
  | {
      ok: false
      error:
        | SnapshotValidationError
        | PhiloSnapshotError
        | { code: "FORBIDDEN" | "NOT_FOUND" | "BUSY" | "WRONG_PIPELINE" }
    }

export type CancelDemoRenderResult =
  | { ok: true }
  | {
      ok: false
      code: "FORBIDDEN" | "NOT_FOUND" | "ALREADY_FINISHED" | "CANNOT_CANCEL"
    }

/**
 * Khởi tạo tác vụ render demo video từ snapshot được chốt.
 * Sử dụng advisory lock theo videoId để đảm bảo an toàn đồng thời.
 */
export async function requestDemoRender(
  videoId: string
): Promise<RequestDemoRenderResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, error: { code: "FORBIDDEN" } }
  }

  if (!videoId || typeof videoId !== "string") {
    return { ok: false, error: { code: "NOT_FOUND" } }
  }

  const result = await withVideoLock(prisma, videoId, async (tx) => {
    const video = await tx.studioVideo.findFirst({
      where: { id: videoId, userId: user.id },
      select: { id: true, pipeline: true },
    })
    if (!video) {
      return { ok: false, error: { code: "NOT_FOUND" } } as const
    }
    const isPhilo = video.pipeline === "philosophy"
    if (!isPhilo) {
      try {
        requirePipeline(video, "ai_muse")
      } catch {
        return { ok: false, error: { code: "WRONG_PIPELINE" } } as const
      }
    }

    // Kiểm tra không có job nào đang chạy trên video này
    const busyJob = await tx.studioJob.findFirst({
      where: {
        videoId: video.id,
        userId: user.id,
        status: { in: ["queued", "running"] },
      },
      select: { id: true },
    })
    if (busyJob) {
      return { ok: false, error: { code: "BUSY" } } as const
    }

    // Lấy hoặc tạo snapshot bất biến trên cùng transaction tx
    const snapshotRes = isPhilo
      ? await getOrCreatePhiloSnapshot(tx, user.id, video.id)
      : await getOrCreateSnapshot(tx, user.id, video.id)
    if (!snapshotRes.ok) {
      return { ok: false, error: snapshotRes.error } as const
    }

    const snapshot = snapshotRes.snapshot

    // Tạo bản ghi StudioDemoRender
    const demoRender = await tx.studioDemoRender.create({
      data: {
        userId: user.id,
        videoId: video.id,
        snapshotId: snapshot.id,
        status: "queued",
        progress: 0,
      },
      select: { id: true },
    })

    // Enqueue job vào hàng đợi worker
    const { id: jobId } = await enqueueJob(tx as unknown as PrismaClient, {
      userId: user.id,
      type: "muse_demo_render",
      videoId: video.id,
      payload: {
        demoRenderId: demoRender.id,
        snapshotId: snapshot.id,
      },
    })

    // Cập nhật jobId vào demoRender
    await tx.studioDemoRender.update({
      where: { id: demoRender.id },
      data: { jobId },
    })

    return {
      ok: true,
      jobId,
      demoRenderId: demoRender.id,
      snapshotVersion: snapshot.version,
    } as const
  })

  if (!result.ok) {
    if ("code" in result && result.code === "BUSY") {
      return { ok: false, error: { code: "BUSY" } }
    }
    return result as RequestDemoRenderResult
  }

  revalidatePath(`/youtube/videos/${videoId}`)
  revalidatePath("/youtube")
  return result
}

/**
 * Hủy tác vụ render demo đang chạy hoặc đang chờ.
 * Chấp nhận targetId là jobId hoặc demoRenderId, kiểm tra quyền và quan hệ video/demo/job.
 * Nếu job đang queued, hủy job và đồng thời cập nhật demoRender thành cancelled.
 */
export async function cancelDemoRender(
  videoId: string,
  targetId: string
): Promise<CancelDemoRenderResult> {
  const user = await getStudioUser()
  if (!user) {
    return { ok: false, code: "FORBIDDEN" }
  }

  if (!targetId || typeof targetId !== "string" || !videoId) {
    return { ok: false, code: "NOT_FOUND" }
  }

  const result = await prisma.$transaction<CancelDemoRenderResult>(
    async (tx) => {
      // 1. Tìm và khóa dòng studio_demo_renders liên quan bằng FOR UPDATE
      const demoRenders = await tx.$queryRaw<
        Array<{ id: string; job_id: string | null; status: string }>
      >`
        SELECT id, job_id, status
        FROM studio_demo_renders
        WHERE (id = ${targetId} OR job_id = ${targetId})
          AND user_id = ${user.id}
          AND video_id = ${videoId}
        FOR UPDATE
      `
      const demoRender = demoRenders[0] ?? null
      const targetJobId = demoRender?.job_id ?? targetId

      // 2. Tìm và khóa dòng studio_jobs bằng FOR UPDATE
      const jobs = await tx.$queryRaw<
        Array<{ id: string; status: string; cancel_requested: boolean }>
      >`
        SELECT id, status, cancel_requested
        FROM studio_jobs
        WHERE id = ${targetJobId}
          AND user_id = ${user.id}
          AND video_id = ${videoId}
        FOR UPDATE
      `
      const job = jobs[0] ?? null

      if (!job && !demoRender) {
        return { ok: false, code: "NOT_FOUND" }
      }

      const now = new Date()

      // Bảo toàn kết quả: Không hủy hay xóa demo đã công bố thành công
      if (job?.status === "succeeded" || demoRender?.status === "completed") {
        return { ok: false, code: "ALREADY_FINISHED" }
      }

      if (job?.status === "cancelled" || job?.status === "failed") {
        if (
          demoRender &&
          (demoRender.status === "queued" || demoRender.status === "rendering")
        ) {
          await tx.studioDemoRender.update({
            where: { id: demoRender.id },
            data: {
              status: "cancelled",
              finishedAt: now,
              error: "Cancelled by user",
            },
          })
        }
        return { ok: true }
      }

      if (job?.status === "queued") {
        // Worker chưa claim: Hủy nguyên tử cả StudioJob và StudioDemoRender
        await tx.studioJob.update({
          where: { id: job.id },
          data: {
            status: "cancelled",
            cancelRequested: true,
            finishedAt: now,
          },
        })

        if (demoRender && demoRender.status !== "cancelled") {
          await tx.studioDemoRender.update({
            where: { id: demoRender.id },
            data: {
              status: "cancelled",
              finishedAt: now,
              error: "Cancelled by user",
            },
          })
        }
        return { ok: true }
      }

      if (job?.status === "running") {
        // Worker đã claim và đang chạy: Đặt cờ cancelRequested để worker dừng an toàn và dọn file tạm
        await tx.studioJob.update({
          where: { id: job.id },
          data: {
            cancelRequested: true,
          },
        })
        return { ok: true }
      }

      if (
        demoRender &&
        (demoRender.status === "queued" || demoRender.status === "rendering")
      ) {
        await tx.studioDemoRender.update({
          where: { id: demoRender.id },
          data: {
            status: "cancelled",
            finishedAt: now,
            error: "Cancelled by user",
          },
        })
        return { ok: true }
      }

      return { ok: false, code: "CANNOT_CANCEL" }
    }
  )

  if (!result.ok) {
    return result
  }

  if (videoId) {
    revalidatePath(`/youtube/videos/${videoId}`)
    revalidatePath("/youtube")
  }

  return { ok: true }
}

export type DemoRenderView = {
  id: string
  jobId: string | null
  version: number
  status: string
  progress: number
  sizeBytes: number | null
  durationSeconds: number | null
  error: string | null
  isStale: boolean
  staleReason?: "hash_mismatch" | "invalid_build" | null
  createdAt: Date
  finishedAt: Date | null
}

export type VideoPlayerData = {
  eligibility:
    | { ok: true; snapshotHash: string; totalDurationMs: number }
    | { ok: false; error: SnapshotValidationError }
  latestDemo: DemoRenderView | null
  demoHistory: DemoRenderView[]
  scenesForPlayer: Array<{
    sceneId: string
    position: number
    durationInFrames: number
    clipUrl: string
    captions?: Array<{ text: string; startMs: number; endMs: number }>
    audioUrl?: string
    audioOffsetFrames?: number
  }>
  subtitles?: boolean
  musicUrl?: string | null
  musicVolume?: number
  aspect: "16:9" | "9:16"
  width: number
  height: number
  fps: number
  totalFrames: number
}

/**
 * Lấy toàn bộ dữ liệu cần thiết cho Remotion Player và bảng quản lý bản render demo.
 */
export async function getVideoPlayerData(
  videoId: string
): Promise<VideoPlayerData | null> {
  const user = await getStudioUser()
  if (!user || !videoId) return null

  const video = await prisma.studioVideo.findFirst({
    where: { id: videoId, userId: user.id },
    select: {
      id: true,
      aspect: true,
      museSubtitles: true,
    },
  })
  if (!video) return null

  const eligibilityRes = await validateSnapshotEligibility(
    prisma,
    user.id,
    videoId
  )

  const demos = await prisma.studioDemoRender.findMany({
    where: { videoId, userId: user.id },
    include: {
      snapshot: { select: { version: true, snapshotHash: true } },
      job: { select: { status: true, error: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 10,
  })

  const currentHash = eligibilityRes.ok ? eligibilityRes.snapshotHash : null

  const mappedDemos: DemoRenderView[] = demos.map((d) => {
    let effectiveStatus = d.status
    let effectiveError = d.error

    // Đồng bộ tự lành nếu job liên kết đã chuyển sang terminal (cancelled/failed) nhưng demo chưa cập nhật
    if (
      (d.status === "queued" || d.status === "rendering") &&
      d.job &&
      (d.job.status === "cancelled" || d.job.status === "failed")
    ) {
      effectiveStatus = d.job.status
      if (!effectiveError && d.job.error) {
        effectiveError = d.job.error
      }
      prisma.studioDemoRender
        .update({
          where: { id: d.id },
          data: {
            status: d.job.status,
            finishedAt: new Date(),
            error:
              effectiveError ??
              (d.job.status === "cancelled" ? "Cancelled by user" : null),
          },
        })
        .catch(() => {})
    }

    const isStale = eligibilityRes.ok
      ? d.snapshot.snapshotHash !== currentHash
      : true
    const staleReason = !eligibilityRes.ok
      ? ("invalid_build" as const)
      : d.snapshot.snapshotHash !== currentHash
      ? ("hash_mismatch" as const)
      : null

    return {
      id: d.id,
      jobId: d.jobId,
      version: d.snapshot.version,
      status: effectiveStatus,
      progress: d.progress,
      sizeBytes: d.sizeBytes,
      durationSeconds: d.durationSeconds,
      error: effectiveError,
      isStale,
      staleReason,
      createdAt: d.createdAt,
      finishedAt: d.finishedAt,
    }
  })

  const aspect = video.aspect === "9:16" ? "9:16" : "16:9"
  const fps = 30
  const width = aspect === "9:16" ? 720 : 1280
  const height = aspect === "9:16" ? 1280 : 720

  let scenesForPlayer: VideoPlayerData["scenesForPlayer"] = []
  let totalFrames = 0

  if (eligibilityRes.ok) {
    scenesForPlayer = eligibilityRes.manifestData.scenes.map((s) => ({
      sceneId: s.sceneId,
      position: s.position,
      durationInFrames: s.durationInFrames,
      clipUrl: `/api/studio/clips/${s.clipId}`,
      captions: s.captions,
      audioUrl: s.audioAssetId ? `/api/studio/assets/${s.audioAssetId}` : undefined,
      audioOffsetFrames: audioOffsetMsToFrames(s.audioOffsetMs, fps),
    }))
    totalFrames = eligibilityRes.manifestData.totalFrames
  }

  return {
    eligibility: eligibilityRes.ok
      ? {
          ok: true,
          snapshotHash: eligibilityRes.snapshotHash,
          totalDurationMs: eligibilityRes.manifestData.totalDurationMs,
        }
      : { ok: false, error: eligibilityRes.error },
    latestDemo: mappedDemos[0] ?? null,
    demoHistory: mappedDemos,
    scenesForPlayer,
    subtitles: eligibilityRes.ok
      ? eligibilityRes.manifestData.subtitles
      : Boolean(video.museSubtitles),
    musicUrl:
      eligibilityRes.ok && eligibilityRes.manifestData.musicAssetId
        ? `/api/studio/assets/${eligibilityRes.manifestData.musicAssetId}`
        : null,
    musicVolume: eligibilityRes.ok ? eligibilityRes.manifestData.musicVolume : undefined,
    aspect,
    width,
    height,
    fps,
    totalFrames,
  }
}

export type DeleteDemoRenderResult = { ok: true } | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" | "BUSY" }

/** Xóa một bản render đã xong/lỗi/hủy: xóa file MP4 rồi dòng DB. Bản đang xếp hàng hoặc đang render thì từ chối. */
export async function deleteDemoRender(videoId: string, demoId: string): Promise<DeleteDemoRenderResult> {
  const user = await getStudioUser()
  if (!user) return { ok: false, code: "FORBIDDEN" }
  if (!videoId || !demoId || typeof videoId !== "string" || typeof demoId !== "string") return { ok: false, code: "NOT_FOUND" }
  const demo = await prisma.studioDemoRender.findFirst({ where: { id: demoId, videoId, userId: user.id } })
  if (!demo) return { ok: false, code: "NOT_FOUND" }
  if (demo.status === "queued" || demo.status === "rendering") return { ok: false, code: "BUSY" }
  if (demo.filePath) {
    const root = path.resolve(storageRoot()) + path.sep
    const file = path.resolve(demo.filePath)
    if (file.startsWith(root)) await fs.rm(file, { force: true })
  }
  await prisma.studioDemoRender.delete({ where: { id: demo.id } })
  revalidatePath(`/youtube/videos/${videoId}`)
  return { ok: true }
}
