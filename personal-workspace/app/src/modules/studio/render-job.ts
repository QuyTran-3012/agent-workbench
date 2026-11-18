import fs from "node:fs"
import http from "node:http"
import type { AddressInfo } from "node:net"
import path from "node:path"
import { bundle } from "@remotion/bundler"
import { makeCancelSignal, renderMedia, selectComposition } from "@remotion/renderer"
import type { PrismaClient, StudioJob } from "@/generated/prisma/client"
import {
  appendLog,
  finishJob,
  heartbeat,
  isCancelRequested,
} from "./jobs"
import { parseRange } from "./range"
import { buildPhiloInputProps, startEphemeralAssetServer, verifyRenderedMp4 } from "./philosophy/render"
import type { PhiloSnapshotManifest } from "./philosophy/snapshot"
import { COMPOSITION_ID, PHILO_COMPOSITION_ID } from "./remotion/Root"
import { audioOffsetMsToFrames } from "./remotion/muse-captions"
import type {
  CompositionSceneItem,
  MuseStitchedCompositionProps,
  PhilosophyCompositionProps,
} from "./remotion/types"
import {
  normalizeSnapshotManifest,
  type SnapshotManifest,
  type SnapshotSceneItem,
} from "./snapshot"
import { assetPath, clipPath, demoDir, demoPath, tempRenderPath } from "./storage"

export type DemoRenderJobPayload = {
  demoRenderId: string
  snapshotId: string
}

/**
 * Khởi động một máy chủ HTTP cục bộ tạm thời chỉ lắng nghe trên 127.0.0.1 (loopback),
 * phục vụ các clip MP4 đã được xác thực trong snapshot cho headless Chrome của Remotion.
 * Hỗ trợ HTTP Range request để Remotion seeking/stream khung hình chuẩn xác.
 */
export function startEphemeralClipServer(
  userId: string,
  videoId: string,
  scenes: SnapshotSceneItem[],
  extraAssetIds: string[] = []
): Promise<{
  port: number
  baseUrl: string
  close: () => Promise<void>
}> {
  const clipMap = new Map<string, SnapshotSceneItem>()
  for (const scene of scenes) {
    clipMap.set(scene.clipId, scene)
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1")
    const clipMatch = /^\/clips\/([A-Za-z0-9_-]+)$/.exec(url.pathname)
    const assetMatch = /^\/assets\/([A-Za-z0-9_-]+)$/.exec(url.pathname)

    if (assetMatch) {
      const assetId = assetMatch[1]
      const hasAsset =
        scenes.some((s) => s.audioAssetId === assetId) ||
        extraAssetIds.includes(assetId)
      if (!hasAsset) {
        res.writeHead(404, { "Content-Type": "text/plain" })
        res.end("Asset Not Found")
        return
      }

      let filePath: string
      try {
        filePath = assetPath(userId, assetId)
      } catch {
        res.writeHead(400, { "Content-Type": "text/plain" })
        res.end("Invalid Path")
        return
      }

      fs.stat(filePath, (err, stats) => {
        if (err || !stats.isFile()) {
          res.writeHead(404, { "Content-Type": "text/plain" })
          res.end("File Not Found")
          return
        }

        const size = stats.size
        const rangeHeader = req.headers.range
        const parsed = parseRange(rangeHeader, size)

        if (parsed === "unsatisfiable") {
          res.writeHead(416, {
            "Accept-Ranges": "bytes",
            "Content-Range": `bytes */${size}`,
          })
          res.end()
          return
        }

        if (parsed !== null) {
          const { start, end } = parsed
          const chunkLength = end - start + 1
          res.writeHead(206, {
            "Accept-Ranges": "bytes",
            "Content-Type": "audio/mpeg",
            "Content-Range": `bytes ${start}-${end}/${size}`,
            "Content-Length": String(chunkLength),
          })
          fs.createReadStream(filePath, { start, end }).pipe(res)
          return
        }

        res.writeHead(200, {
          "Accept-Ranges": "bytes",
          "Content-Type": "audio/mpeg",
          "Content-Length": String(size),
        })
        fs.createReadStream(filePath).pipe(res)
      })
      return
    }

    if (!clipMatch) {
      res.writeHead(404, { "Content-Type": "text/plain" })
      res.end("Not Found")
      return
    }

    const clipId = clipMatch[1]
    const scene = clipMap.get(clipId)
    if (!scene) {
      res.writeHead(404, { "Content-Type": "text/plain" })
      res.end("Clip Not Found")
      return
    }

    let filePath: string
    try {
      filePath = clipPath(userId, videoId, scene.sceneId, scene.clipVersion)
    } catch {
      res.writeHead(400, { "Content-Type": "text/plain" })
      res.end("Invalid Path")
      return
    }

    fs.stat(filePath, (err, stats) => {
      if (err || !stats.isFile()) {
        res.writeHead(404, { "Content-Type": "text/plain" })
        res.end("File Not Found")
        return
      }

      const size = stats.size
      const rangeHeader = req.headers.range
      const parsed = parseRange(rangeHeader, size)

      if (parsed === "unsatisfiable") {
        res.writeHead(416, {
          "Accept-Ranges": "bytes",
          "Content-Range": `bytes */${size}`,
        })
        res.end()
        return
      }

      if (parsed !== null) {
        const { start, end } = parsed
        const chunkLength = end - start + 1
        res.writeHead(206, {
          "Accept-Ranges": "bytes",
          "Content-Type": "video/mp4",
          "Content-Range": `bytes ${start}-${end}/${size}`,
          "Content-Length": String(chunkLength),
        })
        fs.createReadStream(filePath, { start, end }).pipe(res)
        return
      }

      res.writeHead(200, {
        "Accept-Ranges": "bytes",
        "Content-Type": "video/mp4",
        "Content-Length": String(size),
      })
      fs.createReadStream(filePath).pipe(res)
    })
  })

  return new Promise((resolve, reject) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as AddressInfo
      const port = addr.port
      resolve({
        port,
        baseUrl: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise<void>((resClose) => {
            server.close(() => resClose())
          }),
      })
    })
    server.on("error", reject)
  })
}

/**
 * Thực thi job render demo video từ snapshot cố định.
 */
export function getRenderConcurrency(): number {
  // shortcut: giới hạn cố định theo env, chưa tự đo tải host; tăng khi đo được máy còn dư CPU/RAM.
  const raw = Number(process.env.STUDIO_RENDER_CONCURRENCY)
  return Number.isInteger(raw) && raw >= 1 && raw <= 4 ? raw : 2
}

export async function runDemoRenderJob(ctx: {
  db: PrismaClient
  job: StudioJob
  /** Token của lần xử lý hiện tại; thiếu thì chạy không fencing (worker cũ/test). */
  attemptToken?: string
  /** Abort khi worker tắt: dừng render, giữ job ở running để pg-boss retry. */
  signal?: AbortSignal
}): Promise<Record<string, unknown> | void> {
  const { db, job } = ctx
  const token = ctx.attemptToken
  const log = (msg: string) => appendLog(db, job.id, msg, token)
  const finish = (result: Parameters<typeof finishJob>[2]) =>
    finishJob(db, job.id, result, token)
  // Mất quyền = job đã sang attempt khác hoặc đã kết thúc: không được ghi gì thêm.
  const lostOwnership = async () => {
    if (!token) return false
    const row = await db.studioJob.findUnique({
      where: { id: job.id },
      select: { executionToken: true, status: true },
    })
    return !row || row.executionToken !== token || row.status !== "running"
  }
  const payload = job.payload as unknown as DemoRenderJobPayload

  if (!payload?.demoRenderId || !payload?.snapshotId) {
    await log("Lỗi: Payload thiếu demoRenderId hoặc snapshotId")
    await finish({
      status: "failed",
      error: "MISSING_PAYLOAD_FIELDS",
    })
    return { failed: true, error: "MISSING_PAYLOAD_FIELDS" }
  }

  const demoRender = await db.studioDemoRender.findFirst({
    where: { id: payload.demoRenderId, userId: job.userId },
  })
  if (!demoRender) {
    await log("Lỗi: Không tìm thấy bản ghi StudioDemoRender")
    await finish({ status: "failed", error: "DEMO_RENDER_NOT_FOUND" })
    return { failed: true, error: "DEMO_RENDER_NOT_FOUND" }
  }

  const snapshotRecord = await db.studioVideoSnapshot.findFirst({
    where: { id: payload.snapshotId, userId: job.userId },
  })
  if (!snapshotRecord) {
    await log("Lỗi: Không tìm thấy bản ghi StudioVideoSnapshot")
    await db.studioDemoRender.update({
      where: { id: demoRender.id },
      data: { status: "failed", error: "SNAPSHOT_NOT_FOUND", finishedAt: new Date() },
    })
    await finish({ status: "failed", error: "SNAPSHOT_NOT_FOUND" })
    return { failed: true, error: "SNAPSHOT_NOT_FOUND" }
  }

  const rawManifest = snapshotRecord.manifest as unknown as SnapshotManifest | PhiloSnapshotManifest
  const philo = "pipeline" in rawManifest && rawManifest.pipeline === "philosophy"
  const manifest = philo ? (rawManifest as unknown as SnapshotManifest) : normalizeSnapshotManifest(rawManifest)
  const videoId = snapshotRecord.videoId

  // Kiểm tra yêu cầu hủy sớm
  if (await isCancelRequested(db, job.id)) {
    await log("Tác vụ đã bị hủy trước khi bắt đầu render")
    await db.studioDemoRender.update({
      where: { id: demoRender.id },
      data: { status: "cancelled", finishedAt: new Date(), error: "Cancelled by user" },
    })
    await finish({ status: "cancelled" })
    return { cancelled: true }
  }

  // Cập nhật trạng thái render
  await db.studioDemoRender.update({
    where: { id: demoRender.id },
    data: { status: "rendering", progress: 0 },
  })
  await log(`Bắt đầu render demo cho video ${videoId} (Snapshot v${manifest.version}, ${manifest.scenes.length} cảnh)`
  )

  const tempFile = tempRenderPath(job.userId, videoId, job.id)
  const targetDir = demoDir(job.userId, videoId)
  const finalFile = demoPath(job.userId, videoId, demoRender.id)

  await fs.promises.mkdir(path.dirname(tempFile), { recursive: true })
  await fs.promises.rm(tempFile, { force: true }).catch(() => {})
  await fs.promises.mkdir(targetDir, { recursive: true })

  // Khởi động clip streamer server
  let clipServer: { baseUrl: string; close: () => Promise<void> } | null = null
  let heartbeatTimer: NodeJS.Timeout | null = null
  const { cancelSignal, cancel } = makeCancelSignal()
  if (ctx.signal?.aborted) cancel()
  else ctx.signal?.addEventListener("abort", () => cancel(), { once: true })

  try {
    let inputProps: MuseStitchedCompositionProps | PhilosophyCompositionProps
    if (philo) {
      const pm = rawManifest as PhiloSnapshotManifest
      const ids = [...new Set([...pm.scenes.flatMap((s) => [s.imageAssetId, s.audioAssetId]), ...(pm.musicAssetId ? [pm.musicAssetId] : []), ...(pm.outroAssetId ? [pm.outroAssetId] : [])])]
      const rows = await db.studioAsset.findMany({
        where: { id: { in: ids }, userId: job.userId },
        select: { id: true, mime: true },
      })
      clipServer = await startEphemeralAssetServer(job.userId, new Map(rows.map((r) => [r.id, r.mime])))
      // shortcut: tick và logo chưa có nguồn cấp phép, để null (end card chỉ hiện chữ); thêm khi có file.
      inputProps = buildPhiloInputProps(pm, clipServer.baseUrl, { tick: null, logo: null })
    } else {
      const extraAssetIds = manifest.musicAssetId ? [manifest.musicAssetId] : []
      const server = await startEphemeralClipServer(job.userId, videoId, manifest.scenes, extraAssetIds)
      clipServer = server
      const compositionScenes: CompositionSceneItem[] = manifest.scenes.map((s) => ({
        sceneId: s.sceneId,
        position: s.position,
        durationInFrames: s.durationInFrames,
        clipUrl: `${server.baseUrl}/clips/${s.clipId}`,
        clipWidth: s.clipWidth,
        clipHeight: s.clipHeight,
        captions: s.captions ?? [],
        audioUrl: s.audioAssetId ? `${server.baseUrl}/assets/${s.audioAssetId}` : undefined,
        audioOffsetFrames: audioOffsetMsToFrames(s.audioOffsetMs, manifest.fps),
      }))
      inputProps = {
        scenes: compositionScenes,
        subtitles: manifest.subtitles,
        aspect: manifest.aspect,
        width: manifest.width,
        height: manifest.height,
        fps: manifest.fps,
        totalFrames: manifest.totalFrames,
        musicUrl: manifest.musicAssetId ? `${server.baseUrl}/assets/${manifest.musicAssetId}` : null,
        musicVolume: manifest.musicVolume,
      }
    }

    await log("Đang đóng gói Remotion bundle...")
    const bundleLocation = await bundle({
      entryPoint: path.resolve(
        process.cwd(),
        "src/modules/studio/remotion/index.ts"
      ),
      webpackOverride: (config) => config,
    })

    if (await isCancelRequested(db, job.id)) {
      cancel()
      throw new Error("CANCELLED")
    }

    await log("Đang chọn composition...")
    const composition = await selectComposition({
      serveUrl: bundleLocation,
      id: philo ? PHILO_COMPOSITION_ID : COMPOSITION_ID,
      inputProps,
    })

    await log(`Đang render ${composition.durationInFrames} khung hình (${manifest.width}x${manifest.height} @ ${manifest.fps}fps)...`
    )

    // Khởi động heartbeat và giám sát hủy định kỳ
    heartbeatTimer = setInterval(async () => {
      try {
        await heartbeat(db, job.id, token)
        if (
          ctx.signal?.aborted ||
          (await isCancelRequested(db, job.id)) ||
          (await lostOwnership())
        ) {
          cancel()
        }
      } catch {
        // bỏ qua lỗi tạm thời trong heartbeat
      }
    }, 3000)

    let lastLoggedProgress = 0
    await renderMedia({
      composition,
      serveUrl: bundleLocation,
      codec: "h264",
      outputLocation: tempFile,
      inputProps,
      cancelSignal,
      concurrency: getRenderConcurrency(),
      onProgress: async ({ progress }) => {
        const percent = Math.round(progress * 100)
        if (percent >= lastLoggedProgress + 20) {
          lastLoggedProgress = percent
          await log(`Tiến độ render: ${percent}%`)
        }
        await db.studioDemoRender.update({
          where: { id: demoRender.id },
          data: { progress: percent },
        })
      },
    })

    if (heartbeatTimer) clearInterval(heartbeatTimer)

    if (philo) {
      await verifyRenderedMp4(tempFile, {
        width: manifest.width,
        height: manifest.height,
        fps: manifest.fps,
        totalFrames: manifest.totalFrames,
      })
    }

    // Xác nhận file tạm có tồn tại và hợp lệ
    const stat = await fs.promises.stat(tempFile)
    if (stat.size === 0) {
      throw new Error("EMPTY_TEMP_FILE")
    }
    const durationSeconds = manifest.totalDurationMs / 1000

    let finalFileCreated = false
    let transactionCommitted = false

    // THỨ TỰ THẮNG NGUYÊN TỬ GIỮA CANCEL VÀ CÔNG BỐ (PUBLISH):
    // Worker mở transaction với FOR UPDATE trên studio_jobs
    try {
      const publishDecision = await db.$transaction(async (tx) => {
        const rows = await tx.$queryRaw<
          Array<{
            id: string
            status: string
            cancel_requested: boolean
            execution_token: string | null
          }>
        >`
          SELECT id, status, cancel_requested, execution_token
          FROM studio_jobs
          WHERE id = ${job.id}
          FOR UPDATE
        `
        const jobRow = rows[0]
        if (
          !jobRow ||
          jobRow.status !== "running" ||
          (token && jobRow.execution_token !== token)
        ) {
          return { canPublish: false as const, stale: true }
        }
        if (jobRow.cancel_requested) {
          return { canPublish: false as const, stale: false }
        }

        // Di chuyển an toàn từ file tạm sang file chính thức trước khi cập nhật DB.
        // Xử lý trường hợp copyFile thất bại giữa chừng để không để lại file đích dở dang.
        try {
          await fs.promises.copyFile(tempFile, finalFile)
          finalFileCreated = true
        } catch (copyErr) {
          await fs.promises.rm(finalFile, { force: true }).catch(() => {})
          throw copyErr
        }

        await tx.studioDemoRender.update({
          where: { id: demoRender.id },
          data: {
            status: "completed",
            progress: 100,
            filePath: finalFile,
            sizeBytes: stat.size,
            durationSeconds,
            finishedAt: new Date(),
          },
        })

        // Video triết lý: render xong là Done, sang chờ duyệt.
        await tx.studioVideo.updateMany({
          where: { id: demoRender.videoId, pipeline: "philosophy", status: "editing" },
          data: { status: "awaiting_review" },
        })

        await tx.studioJob.update({
          where: { id: job.id },
          data: {
            status: "succeeded",
            finishedAt: new Date(),
            result: {
              demoRenderId: demoRender.id,
              sizeBytes: stat.size,
              durationSeconds,
            },
          },
        })

        return {
          canPublish: true as const,
          sizeBytes: stat.size,
          durationSeconds,
        }
      })

      if (!publishDecision.canPublish && publishDecision.stale) {
        // Attempt cũ: attempt mới sở hữu job và file, chỉ dọn file tạm của mình.
        await fs.promises.rm(tempFile, { force: true }).catch(() => {})
        return { stale: true }
      }
      if (!publishDecision.canPublish) {
        // Yêu cầu hủy đã đến TRƯỚC khi công bố kết thúc: HỦY THẮNG
        if (finalFileCreated && fs.existsSync(finalFile)) {
          await fs.promises.rm(finalFile, { force: true }).catch(() => {})
        }
        if (fs.existsSync(tempFile)) {
          await fs.promises.rm(tempFile, { force: true }).catch(() => {})
        }
        await log("Tác vụ render demo đã bị hủy trước khi công bố kết quả."
        )
        await db.studioDemoRender.update({
          where: { id: demoRender.id },
          data: {
            status: "cancelled",
            finishedAt: new Date(),
            error: "Cancelled by user",
          },
        })
        await finish({ status: "cancelled" })
        return { cancelled: true }
      }

      // Transaction đã commit thành công: đánh dấu để không bao giờ xóa video đã công bố
      transactionCommitted = true
      await fs.promises.rm(tempFile, { force: true }).catch(() => {})

      try {
        await log(`Render demo thành công! Dung lượng: ${publishDecision.sizeBytes} bytes, thời lượng: ${publishDecision.durationSeconds}s`
        )
      } catch (logErr) {
        // Nếu transaction công bố demo đã commit thành công, lỗi ghi log sau đó
        // không được xóa video đã công bố hoặc chuyển demo sang failed
        console.warn("[render-job] Failed to append log after successful publish:", logErr)
      }

      return {
        demoRenderId: demoRender.id,
        sizeBytes: publishDecision.sizeBytes,
        durationSeconds: publishDecision.durationSeconds,
      }
    } catch (publishErr) {
      // Nếu transaction hoặc copy file thất bại (chưa commit): Dọn dẹp finalFile nếu đã tạo dở để TRÁNH FILE MỒ CÔI
      if (!transactionCommitted) {
        if (finalFileCreated || fs.existsSync(finalFile)) {
          await fs.promises.rm(finalFile, { force: true }).catch(() => {})
        }
        throw publishErr
      }
    }
  } catch (err: unknown) {
    if (heartbeatTimer) clearInterval(heartbeatTimer)

    // Dọn dẹp file tạm nếu có lỗi hoặc hủy
    try {
      if (fs.existsSync(tempFile)) {
        await fs.promises.rm(tempFile, { force: true })
      }
    } catch {
      // Bỏ qua lỗi dọn file tạm
    }

    if (ctx.signal?.aborted && !(await isCancelRequested(db, job.id))) {
      // Worker đang tắt: trả demo về queued, để attempt sau (pg-boss retry) render lại.
      await db.studioDemoRender
        .updateMany({
          where: { id: demoRender.id, status: "rendering" },
          data: { status: "queued", progress: 0 },
        })
        .catch(() => {})
      throw new Error("SHUTDOWN")
    }
    if (await lostOwnership()) {
      return { stale: true }
    }

    const message = err instanceof Error ? err.message : String(err)
    const wasCancelled =
      message.includes("CANCELLED") ||
      message.includes("cancelled") ||
      (await isCancelRequested(db, job.id))

    if (wasCancelled) {
      await log("Tác vụ render demo đã bị hủy thành công.")
      await db.studioDemoRender.update({
        where: { id: demoRender.id },
        data: { status: "cancelled", finishedAt: new Date(), error: "Cancelled by user" },
      })
      await finish({ status: "cancelled" })
      return { cancelled: true }
    } else {
      await log(`Lỗi trong quá trình render: ${message}`)
      await db.studioDemoRender.update({
        where: { id: demoRender.id },
        data: {
          status: "failed",
          error: message,
          finishedAt: new Date(),
        },
      })
      await finish({ status: "failed", error: message })
      return { failed: true, error: message }
    }
  } finally {
    if (clipServer) {
      await clipServer.close().catch(() => {})
    }
  }
}
