// Render clip xem trước các kiểu chuyển cảnh Philosophy từ 4 cảnh đầu của một video thật.
// Chạy: npm run studio:transition-previews -- --video <videoId> [--only <id>] [--all]
import "dotenv/config"
import fs from "node:fs"
import http from "node:http"
import type { AddressInfo } from "node:net"
import path from "node:path"
import { bundle } from "@remotion/bundler"
import { renderMedia, selectComposition } from "@remotion/renderer"
import { transitionPreviewDir, transitionPreviewPath } from "@/modules/studio/philosophy/transition-previews"
import type { PhiloMotion } from "@/modules/studio/philosophy/script-schema"
import { PHILO_COMPOSITION_ID } from "@/modules/studio/remotion/Root"
import {
  TRANSITION_IDS,
  selectableTransitions,
  type TransitionId,
} from "@/modules/studio/remotion/transitions"
import type { PhilosophyCompositionProps } from "@/modules/studio/remotion/types"
import { assetPath } from "@/modules/studio/storage"
import { prisma } from "@/server/db"

const REMOTION_VERSION = "4.0.541"
const PREVIEW_SCENE_FRAMES = 60
const DEFAULT_MOTION: PhiloMotion = { zoom: [1, 1.08], pan: "none", tick: false }
const VALID_ID_SET: ReadonlySet<string> = new Set(TRANSITION_IDS)

function extFromMime(mime: string | undefined): string {
  switch (mime) {
    case "image/png":
      return "png"
    case "image/jpeg":
      return "jpg"
    case "image/webp":
      return "webp"
    default:
      return "png"
  }
}

function parseArgs(argv: string[]): { videoId: string | null; onlyId: string | null; all: boolean } {
  let videoId: string | null = null
  let onlyId: string | null = null
  let all = false

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === "--all") {
      all = true
    } else if (arg === "--video" && argv[i + 1]) {
      videoId = argv[++i]
    } else if (arg.startsWith("--video=")) {
      videoId = arg.slice("--video=".length)
    } else if (arg === "--only" && argv[i + 1]) {
      onlyId = argv[++i]
    } else if (arg.startsWith("--only=")) {
      onlyId = arg.slice("--only=".length)
    }
  }

  return { videoId, onlyId, all }
}

function startSourceImageServer(
  files: Array<{ filename: string; filePath: string; mime: string }>
): Promise<{ baseUrl: string; close(): Promise<void> }> {
  const byPath = new Map(files.map((f) => [`/${f.filename}`, f]))

  const server = http.createServer((req, res) => {
    if (req.method !== "GET") {
      res.writeHead(405, { "Content-Type": "text/plain" })
      res.end("Method Not Allowed")
      return
    }

    const url = new URL(req.url ?? "/", "http://127.0.0.1")
    const entry = byPath.get(url.pathname)
    if (!entry) {
      res.writeHead(404, { "Content-Type": "text/plain" })
      res.end("Not Found")
      return
    }

    fs.stat(entry.filePath, (err, stats) => {
      if (err || !stats.isFile()) {
        res.writeHead(404, { "Content-Type": "text/plain" })
        res.end("Not Found")
        return
      }
      res.writeHead(200, {
        "Content-Type": entry.mime,
        "Content-Length": String(stats.size),
      })
      fs.createReadStream(entry.filePath).pipe(res)
    })
  })

  return new Promise((resolve, reject) => {
    server.on("error", reject)
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise<void>((done) => server.close(() => done())),
      })
    })
  })
}

async function main(): Promise<void> {
  const { videoId, onlyId, all } = parseArgs(process.argv.slice(2))
  if (!videoId) {
    console.error("Thiếu tham số --video <videoId>")
    process.exitCode = 1
    return
  }

  let targetIds: TransitionId[]
  if (onlyId !== null) {
    if (!VALID_ID_SET.has(onlyId)) {
      console.error(`Kiểu chuyển cảnh không hợp lệ: ${onlyId}`)
      process.exitCode = 1
      return
    }
    targetIds = [onlyId as TransitionId]
  } else if (all) {
    targetIds = [...TRANSITION_IDS]
  } else {
    targetIds = selectableTransitions().map((t) => t.id)
  }

  let server: { baseUrl: string; close(): Promise<void> } | null = null
  try {
    const video = await prisma.studioVideo.findUnique({
      where: { id: videoId },
      select: {
        id: true,
        userId: true,
        pipeline: true,
        scenes: {
          orderBy: { position: "asc" },
          take: 4,
          select: { id: true, position: true, imageAssetId: true },
        },
      },
    })

    if (!video) {
      console.error(`Không tìm thấy video: ${videoId}`)
      process.exitCode = 1
      return
    }

    if (video.pipeline !== "philosophy") {
      console.error(`Video ${videoId} không thuộc pipeline philosophy (${video.pipeline})`)
      process.exitCode = 1
      return
    }

    if (video.scenes.length < 4) {
      console.error(`Video ${videoId} chỉ có ${video.scenes.length} cảnh, cần ít nhất 4 cảnh`)
      process.exitCode = 1
      return
    }

    const missingImages = video.scenes.filter((s) => !s.imageAssetId)
    if (missingImages.length > 0) {
      console.error(
        `Video ${videoId} thiếu ảnh ở các cảnh: ${missingImages.map((s) => `#${s.position}`).join(", ")}`
      )
      process.exitCode = 1
      return
    }

    const assetIds = video.scenes.map((s) => s.imageAssetId!)
    const assets = await prisma.studioAsset.findMany({
      where: { id: { in: assetIds }, userId: video.userId },
      select: { id: true, mime: true },
    })
    const mimeById = new Map(assets.map((a) => [a.id, a.mime]))

    const outDir = transitionPreviewDir()
    const sourceDir = path.join(outDir, "_source")
    await fs.promises.rm(sourceDir, { recursive: true, force: true })
    await fs.promises.mkdir(sourceDir, { recursive: true })

    const sourceFiles: Array<{ filename: string; filePath: string; mime: string }> = []
    for (let i = 0; i < video.scenes.length; i++) {
      const scene = video.scenes[i]
      const assetId = scene.imageAssetId!
      const mime = mimeById.get(assetId)
      if (!mime) {
        console.error(`Không tìm thấy bản ghi StudioAsset ${assetId} cho cảnh #${scene.position}`)
        process.exitCode = 1
        return
      }
      const srcPath = assetPath(video.userId, assetId)
      const filename = `${i + 1}.${extFromMime(mime)}`
      const destPath = path.join(sourceDir, filename)
      await fs.promises.copyFile(srcPath, destPath)
      sourceFiles.push({ filename, filePath: destPath, mime })
    }

    server = await startSourceImageServer(sourceFiles)
    const { baseUrl } = server

    console.log("Đang đóng gói Remotion bundle...")
    const serveUrl = await bundle({
      entryPoint: path.resolve(process.cwd(), "src/modules/studio/remotion/index.ts"),
      webpackOverride: (config) => config,
    })

    const renderedIds: TransitionId[] = []
    const failedIds: TransitionId[] = []

    for (const id of targetIds) {
      const finalPath = transitionPreviewPath(id)
      if (!finalPath) {
        console.error(`Bỏ qua id không hợp lệ: ${id}`)
        failedIds.push(id)
        continue
      }

      const tempPath = path.join(outDir, `.tmp-${id}-${process.pid}.mp4`)
      const inputProps: PhilosophyCompositionProps = {
        aspect: "9:16",
        layout: "fullbleed",
        scenes: sourceFiles.map((file) => ({
          imageUrl: `${baseUrl}/${file.filename}`,
          audioUrl: "",
          durationInFrames: PREVIEW_SCENE_FRAMES,
          cues: [],
          quotes: [],
          motion: DEFAULT_MOTION,
          transition: id,
        })),
        outroUrl: null,
        musicUrl: null,
        tickUrl: null,
        logoUrl: null,
      }

      try {
        await fs.promises.rm(tempPath, { force: true }).catch(() => {})
        const composition = await selectComposition({
          serveUrl,
          id: PHILO_COMPOSITION_ID,
          inputProps,
        })
        await renderMedia({
          composition,
          serveUrl,
          codec: "h264",
          outputLocation: tempPath,
          inputProps,
        })
        await fs.promises.rename(tempPath, finalPath)
        renderedIds.push(id)
        console.log(`Đã render preview: ${id}`)
      } catch (err) {
        await fs.promises.rm(tempPath, { force: true }).catch(() => {})
        failedIds.push(id)
        console.error(`Lỗi render preview ${id}:`, err)
      }
    }

    const manifestPath = path.join(outDir, "manifest.json")
    const tempManifestPath = path.join(outDir, `.tmp-manifest-${process.pid}.json`)
    const manifest = {
      sourceVideoId: video.id,
      renderedAt: new Date().toISOString(),
      remotion: REMOTION_VERSION,
      ids: renderedIds,
    }
    await fs.promises.writeFile(tempManifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8")
    await fs.promises.rename(tempManifestPath, manifestPath)

    if (failedIds.length > 0) {
      console.error(`Render thất bại ${failedIds.length} kiểu: ${failedIds.join(", ")}`)
      process.exitCode = 1
    }
  } finally {
    if (server) {
      await server.close().catch(() => {})
    }
    await prisma.$disconnect().catch(() => {})
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
