import type { PrismaClient } from "@/generated/prisma/client"
import { getSelectedImageAiCredentials } from "../../api-keys/api-keys-repo"
import { deleteAssetFileAndRecord, saveImageAsset } from "../assets"
import { pushImageHistory } from "./image-history"
import { ImageGenError, generateImageBytes } from "./image-client"
import { buildImagePrompt } from "./image-prompt"
import { TtsError, type TtsJobContext } from "./tts-job"

export type ImageJobContext = TtsJobContext & { db: PrismaClient }

/**
 * Job philo_image: tạo ảnh cho từng cảnh được chọn bằng model ảnh trong Settings.
 * Một cảnh lỗi không làm hỏng cảnh khác; chỉ khi mọi cảnh đều lỗi thì job báo lỗi (mã của cảnh lỗi đầu tiên).
 */
export async function runPhiloImageJob(
  ctx: ImageJobContext,
  fetchImpl: typeof fetch = fetch
): Promise<{ done: number; failed: number }> {
  const { db, job } = ctx
  if (!job.videoId) throw new TtsError("INVALID_JOB", "Job không có videoId")
  const video = await db.studioVideo.findFirst({
    where: { id: job.videoId, userId: job.userId, pipeline: "philosophy" },
    select: { id: true, aspect: true, styleId: true },
  })
  if (!video) throw new TtsError("VIDEO_NOT_FOUND")
  const cred = await getSelectedImageAiCredentials(job.userId)
  if (!cred) throw new TtsError("NO_IMAGE_MODEL")

  const scenes = await db.studioScene.findMany({
    where: { videoId: video.id, id: { in: job.sceneIds } },
    orderBy: { position: "asc" },
  })

  const styleIds = [...new Set([video.styleId, ...scenes.map((s) => s.styleId)].filter((x): x is string => Boolean(x)))]
  const styles = new Map(
    (await db.studioStylePreset.findMany({ where: { id: { in: styleIds } } })).map((s) => [s.id, s])
  )
  const aspect = video.aspect === "16:9" ? "16:9" : "9:16"

  let done = 0
  let failed = 0
  let firstError: string | null = null
  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i]
    if (await ctx.cancelled()) throw new TtsError("CANCELLED", "Tác vụ đã bị người dùng hủy")
    await ctx.heartbeat()
    const visual = scene.visual?.trim()
    if (!visual) {
      await ctx.log(`Cảnh ${scene.position + 1}: chưa có mô tả hình ảnh, bỏ qua`)
      failed++
      firstError ??= "NO_VISUAL"
      continue
    }
    await ctx.log(`Tạo ảnh cảnh ${scene.position + 1} (${i + 1}/${scenes.length})...`)

    let bytes: Uint8Array
    try {
      bytes = await generateImageBytes(
        cred,
        { prompt: buildImagePrompt(visual, styles.get(scene.styleId ?? video.styleId ?? ""), aspect), aspect },
        fetchImpl
      )
    } catch (err) {
      if (await ctx.cancelled()) throw new TtsError("CANCELLED", "Tác vụ đã bị người dùng hủy")
      const code = err instanceof ImageGenError ? err.code : "IMAGE_FAILED"
      await ctx.log(`Cảnh ${scene.position + 1}: lỗi ${code}`)
      failed++
      firstError ??= code
      continue
    }

    const saved = await saveImageAsset(job.userId, bytes)
    if (!saved.ok) {
      await ctx.log(`Cảnh ${scene.position + 1}: ${saved.code}, không lưu ảnh`)
      failed++
      firstError ??= saved.code === "TOO_LARGE" ? "FILE_TOO_LARGE" : "INVALID_IMAGE"
      continue
    }

    let pruned: string[] = []
    try {
      pruned = await db.$transaction(async (tx) => {
        const old = await tx.studioScene.findUnique({
          where: { id: scene.id },
          select: { imageAssetId: true, imageStyleKey: true },
        })
        const res = await tx.studioScene.updateMany({
          where: { id: scene.id, videoId: video.id },
          data: { imageAssetId: saved.assetId, imageStyleKey: scene.styleId ?? video.styleId ?? "" },
        })
        if (res.count === 0) return null as never // cảnh đã bị xóa giữa chừng
        // Ảnh cũ vào lịch sử thay vì bị xóa.
        return old?.imageAssetId ? pushImageHistory(tx, scene.id, old.imageAssetId, old.imageStyleKey) : []
      })
    } catch (err) {
      await deleteAssetFileAndRecord(job.userId, saved.assetId)
      throw err
    }
    if (!pruned) {
      await deleteAssetFileAndRecord(job.userId, saved.assetId)
      continue
    }
    for (const id of pruned) await deleteAssetFileAndRecord(job.userId, id)
    done++
  }
  await ctx.log(`Tạo ảnh xong: ${done} cảnh thành công, ${failed} cảnh lỗi`)
  if (done === 0 && failed > 0 && firstError) throw new TtsError(firstError)
  return { done, failed }
}
