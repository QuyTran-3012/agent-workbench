import type { PrismaClient } from "@/generated/prisma/client"
import { getSelectedImageAiCredentials } from "../../api-keys/api-keys-repo"
import { deleteAssetFileAndRecord, saveImageAsset } from "../assets"
import { pushImageHistory } from "./image-history"
import { ImageGenError, generateImageBytes } from "./image-client"
import { buildImagePrompt, frameRatio } from "./image-prompt"
import { runPool } from "./pool"
import { TtsError, type TtsJobContext } from "./tts-job"

export type ImageJobContext = TtsJobContext & { db: PrismaClient }

/**
 * Job philo_image: tạo ảnh cho từng cảnh được chọn bằng model ảnh trong Settings.
 * Một cảnh lỗi không làm hỏng cảnh khác; chỉ khi mọi cảnh đều lỗi thì job báo lỗi (mã của cảnh lỗi đầu tiên).
 */
const IMAGE_CONCURRENCY = 8
const OUTRO_VISUAL =
  "A calm brand closing image: a steaming ceramic tea cup on a wooden table beside a small teapot, soft warm window light, quiet contemplative mood, simple uncluttered composition with empty space in the center."

/** Cảnh kết mặc định của mọi video: tạo một lần, cùng style với ảnh cảnh; lỗi không làm hỏng job. */
async function generateOutro(
  ctx: ImageJobContext,
  cred: NonNullable<Awaited<ReturnType<typeof getSelectedImageAiCredentials>>>,
  video: { id: string; styleId: string | null; outroAssetId: string | null },
  styles: Map<string, { masterPrompt: string; lighting: string | null; negativePrompt: string | null; composition: string | null }>,
  aspect: "16:9" | "9:16",
  layout: string,
  fetchImpl: typeof fetch
): Promise<void> {
  await ctx.log("Tạo ảnh cảnh kết thương hiệu...")
  try {
    const bytes = await generateImageBytes(
      cred,
      { prompt: buildImagePrompt(OUTRO_VISUAL, styles.get(video.styleId ?? ""), aspect, frameRatio(layout, aspect)), aspect },
      fetchImpl
    )
    const saved = await saveImageAsset(ctx.job.userId, bytes)
    if (!saved.ok) return
    const res = await ctx.db.studioVideo.updateMany({
      where: { id: video.id, outroAssetId: video.outroAssetId, outroEnabled: true },
      data: { outroAssetId: saved.assetId },
    })
    if (res.count === 0) await deleteAssetFileAndRecord(ctx.job.userId, saved.assetId)
    else if (video.outroAssetId) await deleteAssetFileAndRecord(ctx.job.userId, video.outroAssetId)
  } catch {
    await ctx.log("Cảnh kết: tạo ảnh lỗi, bỏ qua")
  }
}

export async function runPhiloImageJob(
  ctx: ImageJobContext,
  fetchImpl: typeof fetch = fetch
): Promise<{ done: number; failed: number }> {
  const { db, job } = ctx
  if (!job.videoId) throw new TtsError("INVALID_JOB", "Job không có videoId")
  const video = await db.studioVideo.findFirst({
    where: { id: job.videoId, userId: job.userId, pipeline: "philosophy" },
    select: { id: true, aspect: true, styleId: true, layout: true, outroAssetId: true, outroEnabled: true },
  })
  if (!video) throw new TtsError("VIDEO_NOT_FOUND")
  await db.studioVideo.updateMany({ where: { id: video.id, status: "awaiting_review" }, data: { status: "editing" } }) // sửa lại thì chưa Done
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
  const sceneAspect = aspect // generator chỉ có 9:16 / 16:9; khung giữa chỉ cắt bớt trên dưới

  let done = 0
  let failed = 0
  let firstError: string | null = null
  const total = scenes.length
  const progress = () => ctx.log(`Tiến độ: ${done}/${total}, lỗi ${failed}`)
  await progress()
  // shortcut: tối đa 8 ảnh cùng lúc để không dồn API/DB, tăng IMAGE_CONCURRENCY nếu nhà cung cấp cho phép
  await runPool(scenes, IMAGE_CONCURRENCY, async (scene, i) => {
    if (await ctx.cancelled()) throw new TtsError("CANCELLED", "Tác vụ đã bị người dùng hủy")
    await ctx.heartbeat()
    const visual = scene.visual?.trim()
    if (!visual) {
      await ctx.log(`Cảnh ${scene.position + 1}: chưa có mô tả hình ảnh, bỏ qua`)
      failed++
      firstError ??= "NO_VISUAL"
      await progress()
      return
    }
    await ctx.log(`Tạo ảnh cảnh ${scene.position + 1} (${i + 1}/${scenes.length})...`)

    const prompt = buildImagePrompt(visual, styles.get(scene.styleId ?? video.styleId ?? ""), sceneAspect, frameRatio(video.layout, aspect))
    let bytes: Uint8Array
    try {
      bytes = await generateImageBytes(
        cred,
        { prompt, aspect: sceneAspect },
        fetchImpl
      )
    } catch (err) {
      if (await ctx.cancelled()) throw new TtsError("CANCELLED", "Tác vụ đã bị người dùng hủy")
      const code = err instanceof ImageGenError ? err.code : "IMAGE_FAILED"
      await ctx.log(`Cảnh ${scene.position + 1}: lỗi ${code}`)
      failed++
      firstError ??= code
      await progress()
      return
    }

    const saved = await saveImageAsset(job.userId, bytes)
    if (!saved.ok) {
      await ctx.log(`Cảnh ${scene.position + 1}: ${saved.code}, không lưu ảnh`)
      failed++
      firstError ??= saved.code === "TOO_LARGE" ? "FILE_TOO_LARGE" : "INVALID_IMAGE"
      await progress()
      return
    }

    let pruned: string[] = []
    try {
      pruned = await db.$transaction(async (tx) => {
        const old = await tx.studioScene.findUnique({
          where: { id: scene.id },
          select: { imageAssetId: true, imageStyleKey: true, imagePrompt: true },
        })
        const res = await tx.studioScene.updateMany({
          where: { id: scene.id, videoId: video.id },
          data: { imageAssetId: saved.assetId, imageStyleKey: scene.styleId ?? video.styleId ?? "", imagePrompt: prompt },
        })
        if (res.count === 0) return null as never // cảnh đã bị xóa giữa chừng
        // Ảnh cũ vào lịch sử thay vì bị xóa.
        return old?.imageAssetId ? pushImageHistory(tx, scene.id, old.imageAssetId, old.imageStyleKey, old.imagePrompt) : []
      })
    } catch (err) {
      await deleteAssetFileAndRecord(job.userId, saved.assetId)
      throw err
    }
    if (!pruned) {
      await deleteAssetFileAndRecord(job.userId, saved.assetId)
      return
    }
    for (const id of pruned) await deleteAssetFileAndRecord(job.userId, id)
    done++
    await progress()
  })
  // Job không có cảnh nào = tạo lại ảnh kết; còn lại chỉ tạo khi video bật cảnh kết mà chưa có ảnh.
  if (video.outroEnabled && (scenes.length === 0 || !video.outroAssetId)) {
    await generateOutro(ctx, cred, video, styles, aspect, video.layout, fetchImpl)
  }
  await ctx.log(`Tạo ảnh xong: ${done} cảnh thành công, ${failed} cảnh lỗi`)
  if (done === 0 && failed > 0 && firstError) throw new TtsError(firstError)
  return { done, failed }
}
