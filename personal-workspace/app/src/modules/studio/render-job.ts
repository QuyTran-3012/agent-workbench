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
import { COMPOSITION_ID } from "./remotion/Root"
import type { CompositionSceneItem, MuseStitchedCompositionProps } from "./remotion/types"
import type { SnapshotManifest, SnapshotSceneItem } from "./snapshot"
import { clipPath, demoDir, demoPath, tempRenderPath } from "./storage"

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
  scenes: SnapshotSceneItem[]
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
    const match = /^\/clips\/([A-Za-z0-9_-]+)$/.exec(url.pathname)

    if (!match) {
      res.writeHead(404, { "Content-Type": "text/plain" })
      res.end("Not Found")
      return
    }

    const clipId = match[1]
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
export async function runDemoRenderJob(ctx: {
  db: PrismaClient
  job: StudioJob
}): Promise<Record<string, unknown> | void> {
  const { db, job } = ctx
  const payload = job.payload as unknown as DemoRenderJobPayload

  if (!payload?.demoRenderId || !payload?.snapshotId) {
    await appendLog(db, job.id, "Lỗi: Payload thiếu demoRenderId hoặc snapshotId")
    await finishJob(db, job.id, {
      status: "failed",
      error: "MISSING_PAYLOAD_FIELDS",
    })
    return { failed: true, error: "MISSING_PAYLOAD_FIELDS" }
  }

  const demoRender = await db.studioDemoRender.findFirst({
    where: { id: payload.demoRenderId, userId: job.userId },
  })
  if (!demoRender) {
    await appendLog(db, job.id, "Lỗi: Không tìm thấy bản ghi StudioDemoRender")
    await finishJob(db, job.id, { status: "failed", error: "DEMO_RENDER_NOT_FOUND" })
    return { failed: true, error: "DEMO_RENDER_NOT_FOUND" }
  }

  const snapshotRecord = await db.studioVideoSnapshot.findFirst({
    where: { id: payload.snapshotId, userId: job.userId },
  })
  if (!snapshotRecord) {
    await appendLog(db, job.id, "Lỗi: Không tìm thấy bản ghi StudioVideoSnapshot")
    await db.studioDemoRender.update({
      where: { id: demoRender.id },
      data: { status: "failed", error: "SNAPSHOT_NOT_FOUND", finishedAt: new Date() },
    })
    await finishJob(db, job.id, { status: "failed", error: "SNAPSHOT_NOT_FOUND" })
    return { failed: true, error: "SNAPSHOT_NOT_FOUND" }
  }

  const manifest = snapshotRecord.manifest as unknown as SnapshotManifest
  const videoId = snapshotRecord.videoId

  // Kiểm tra yêu cầu hủy sớm
  if (await isCancelRequested(db, job.id)) {
    await appendLog(db, job.id, "Tác vụ đã bị hủy trước khi bắt đầu render")
    await db.studioDemoRender.update({
      where: { id: demoRender.id },
      data: { status: "cancelled", finishedAt: new Date(), error: "Cancelled by user" },
    })
    await finishJob(db, job.id, { status: "cancelled" })
    return { cancelled: true }
  }

  // Cập nhật trạng thái render
  await db.studioDemoRender.update({
    where: { id: demoRender.id },
    data: { status: "rendering", progress: 0 },
  })
  await appendLog(
    db,
    job.id,
    `Bắt đầu render demo cho video ${videoId} (Snapshot v${manifest.version}, ${manifest.scenes.length} cảnh)`
  )

  const tempFile = tempRenderPath(job.userId, videoId, job.id)
  const targetDir = demoDir(job.userId, videoId)
  const finalFile = demoPath(job.userId, videoId, demoRender.id)

  await fs.promises.mkdir(path.dirname(tempFile), { recursive: true })
  await fs.promises.mkdir(targetDir, { recursive: true })

  // Khởi động clip streamer server
  let clipServer: { port: number; baseUrl: string; close: () => Promise<void> } | null = null
  let heartbeatTimer: NodeJS.Timeout | null = null
  const { cancelSignal, cancel } = makeCancelSignal()

  try {
    clipServer = await startEphemeralClipServer(
      job.userId,
      videoId,
      manifest.scenes
    )

    const compositionScenes: CompositionSceneItem[] = manifest.scenes.map((s) => ({
      sceneId: s.sceneId,
      position: s.position,
      durationInFrames: s.durationInFrames,
      clipUrl: `${clipServer!.baseUrl}/clips/${s.clipId}`,
      clipWidth: s.clipWidth,
      clipHeight: s.clipHeight,
    }))

    const inputProps: MuseStitchedCompositionProps = {
      scenes: compositionScenes,
      aspect: manifest.aspect,
      width: manifest.width,
      height: manifest.height,
      fps: manifest.fps,
      totalFrames: manifest.totalFrames,
    }

    await appendLog(db, job.id, "Đang đóng gói Remotion bundle...")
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

    await appendLog(db, job.id, "Đang chọn composition...")
    const composition = await selectComposition({
      serveUrl: bundleLocation,
      id: COMPOSITION_ID,
      inputProps,
    })

    await appendLog(
      db,
      job.id,
      `Đang render ${composition.durationInFrames} khung hình (${manifest.width}x${manifest.height} @ ${manifest.fps}fps)...`
    )

    // Khởi động heartbeat và giám sát hủy định kỳ
    heartbeatTimer = setInterval(async () => {
      try {
        await heartbeat(db, job.id)
        if (await isCancelRequested(db, job.id)) {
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
      onProgress: async ({ progress }) => {
        const percent = Math.round(progress * 100)
        if (percent >= lastLoggedProgress + 20) {
          lastLoggedProgress = percent
          await appendLog(db, job.id, `Tiến độ render: ${percent}%`)
        }
        await db.studioDemoRender.update({
          where: { id: demoRender.id },
          data: { progress: percent },
        })
      },
    })

    if (heartbeatTimer) clearInterval(heartbeatTimer)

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
          Array<{ id: string; status: string; cancel_requested: boolean }>
        >`
          SELECT id, status, cancel_requested
          FROM studio_jobs
          WHERE id = ${job.id}
          FOR UPDATE
        `
        const jobRow = rows[0]
        if (!jobRow || jobRow.status !== "running" || jobRow.cancel_requested) {
          return { canPublish: false as const }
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

      if (!publishDecision.canPublish) {
        // Yêu cầu hủy đã đến TRƯỚC khi công bố kết thúc: HỦY THẮNG
        if (finalFileCreated && fs.existsSync(finalFile)) {
          await fs.promises.rm(finalFile, { force: true }).catch(() => {})
        }
        if (fs.existsSync(tempFile)) {
          await fs.promises.rm(tempFile, { force: true }).catch(() => {})
        }
        await appendLog(
          db,
          job.id,
          "Tác vụ render demo đã bị hủy trước khi công bố kết quả."
        )
        await db.studioDemoRender.update({
          where: { id: demoRender.id },
          data: {
            status: "cancelled",
            finishedAt: new Date(),
            error: "Cancelled by user",
          },
        })
        await finishJob(db, job.id, { status: "cancelled" })
        return { cancelled: true }
      }

      // Transaction đã commit thành công: đánh dấu để không bao giờ xóa video đã công bố
      transactionCommitted = true
      await fs.promises.rm(tempFile, { force: true }).catch(() => {})

      try {
        await appendLog(
          db,
          job.id,
          `Render demo thành công! Dung lượng: ${publishDecision.sizeBytes} bytes, thời lượng: ${publishDecision.durationSeconds}s`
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

    const message = err instanceof Error ? err.message : String(err)
    const wasCancelled =
      message.includes("CANCELLED") ||
      message.includes("cancelled") ||
      (await isCancelRequested(db, job.id))

    if (wasCancelled) {
      await appendLog(db, job.id, "Tác vụ render demo đã bị hủy thành công.")
      await db.studioDemoRender.update({
        where: { id: demoRender.id },
        data: { status: "cancelled", finishedAt: new Date(), error: "Cancelled by user" },
      })
      await finishJob(db, job.id, { status: "cancelled" })
      return { cancelled: true }
    } else {
      await appendLog(db, job.id, `Lỗi trong quá trình render: ${message}`)
      await db.studioDemoRender.update({
        where: { id: demoRender.id },
        data: {
          status: "failed",
          error: message,
          finishedAt: new Date(),
        },
      })
      await finishJob(db, job.id, { status: "failed", error: message })
      return { failed: true, error: message }
    }
  } finally {
    if (clipServer) {
      await clipServer.close().catch(() => {})
    }
  }
}
