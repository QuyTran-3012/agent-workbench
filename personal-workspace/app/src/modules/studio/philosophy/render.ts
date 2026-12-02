import fs from "node:fs"
import http from "node:http"
import type { AddressInfo } from "node:net"
import { getVideoMetadata } from "@remotion/renderer"
import { parseRange } from "../range"
import { resolveSceneTransitions } from "../remotion/transitions"
import type { PhilosophyCompositionProps } from "../remotion/types"
import { assetPath } from "../storage"
import type { PhiloSnapshotManifest } from "./snapshot"

/** Serves only the listed assets to the headless Chrome of Remotion, on loopback with Range support. */
export function startEphemeralAssetServer(
  userId: string,
  assets: Map<string, string>
): Promise<{ baseUrl: string; close(): Promise<void> }> {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1")
    const match = /^\/assets\/([A-Za-z0-9_-]+)$/.exec(url.pathname)
    const mime = match ? assets.get(match[1]) : undefined
    if (!match || !mime) {
      res.writeHead(404, { "Content-Type": "text/plain" })
      res.end("Not Found")
      return
    }
    let filePath: string
    try {
      filePath = assetPath(userId, match[1])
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
      const range = parseRange(req.headers.range, size)
      if (range === "unsatisfiable") {
        res.writeHead(416, { "Accept-Ranges": "bytes", "Content-Range": `bytes */${size}` })
        res.end()
        return
      }
      if (range) {
        res.writeHead(206, {
          "Accept-Ranges": "bytes",
          "Content-Type": mime,
          "Content-Range": `bytes ${range.start}-${range.end}/${size}`,
          "Content-Length": String(range.end - range.start + 1),
        })
        fs.createReadStream(filePath, range).pipe(res)
        return
      }
      res.writeHead(200, { "Accept-Ranges": "bytes", "Content-Type": mime, "Content-Length": String(size) })
      fs.createReadStream(filePath).pipe(res)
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

export function buildPhiloInputProps(
  manifest: PhiloSnapshotManifest,
  baseUrl: string,
  staticUrls: { tick: string | null; logo: string | null }
): PhilosophyCompositionProps {
  const url = (id: string) => `${baseUrl}/assets/${id}`
  const transitions = resolveSceneTransitions(
    manifest.transition,
    manifest.scenes.map((s) => s.transition)
  )
  return {
    aspect: manifest.aspect ?? "9:16",
    layout: manifest.layout ?? "fullbleed",
    scenes: manifest.scenes.map((s, i) => ({
      imageUrl: url(s.imageAssetId),
      title: s.name,
      audioUrl: url(s.audioAssetId),
      durationInFrames: s.durationInFrames,
      cues: s.audioCues,
      quotes: s.quotes.map((q) => q.text),
      motion: s.motion,
      transition: transitions[i],
    })),
    outroUrl: manifest.outroAssetId ? url(manifest.outroAssetId) : null,
    musicUrl: manifest.musicAssetId ? url(manifest.musicAssetId) : null,
    musicVolume: manifest.musicVolume,
    tickUrl: staticUrls.tick,
    logoUrl: staticUrls.logo,
  }
}

export async function verifyRenderedMp4(
  filePath: string,
  expected: { width: number; height: number; fps: number; totalFrames: number }
): Promise<void> {
  const meta = await getVideoMetadata(filePath)
  const frames = (meta.durationInSeconds ?? 0) * expected.fps
  if (
    meta.width !== expected.width ||
    meta.height !== expected.height ||
    !meta.audioCodec ||
    Math.abs(frames - expected.totalFrames) > 1
  ) {
    throw new Error("RENDER_OUTPUT_INVALID")
  }
}
