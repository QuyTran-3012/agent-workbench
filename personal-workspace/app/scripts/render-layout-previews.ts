// Render clip xem trước cho từng layout từ 2 cảnh đầu của video triết lý mới nhất đã có snapshot.
// Chạy: npx tsx scripts/render-layout-previews.ts  → public/layout-previews/{fullbleed,framed}.mp4
import "dotenv/config"
import fs from "node:fs"
import path from "node:path"
import { bundle } from "@remotion/bundler"
import { renderMedia, selectComposition } from "@remotion/renderer"
import { prisma } from "../src/server/db"
import { startEphemeralAssetServer, buildPhiloInputProps } from "../src/modules/studio/philosophy/render"
import { PHILO_COMPOSITION_ID } from "../src/modules/studio/remotion/Root"
import { DEFAULT_TAIL, philoDimensions, sceneFrames, totalFrames } from "../src/modules/studio/remotion/philosophy-timing"
import type { PhiloSnapshotManifest } from "../src/modules/studio/philosophy/snapshot"


async function main() {
  // Lấy 2 cảnh đầu (đã có ảnh + audio) của một video triết lý bất kỳ.
  const rows = await prisma.studioScene.findMany({
    where: { video: { pipeline: "philosophy" }, imageAssetId: { not: null }, audioAssetId: { not: null }, audioDurationMs: { not: null } },
    orderBy: [{ videoId: "asc" }, { position: "asc" }],
    include: { video: { select: { userId: true, aspect: true } } },
  })
  const first = rows[0]
  if (!first) throw new Error("Chưa có cảnh nào đủ ảnh và audio để làm mẫu")
  const picked = rows.filter((r) => r.videoId === first.videoId).slice(0, 2)
  const scenes = picked.map((s) => ({
    sceneId: s.id,
    position: s.position,
    imageAssetId: s.imageAssetId!,
    audioAssetId: s.audioAssetId!,
    audioDurationMs: s.audioDurationMs!,
    audioCues: s.audioCues as unknown as PhiloSnapshotManifest["scenes"][number]["audioCues"],
    durationInFrames: sceneFrames(s.audioDurationMs!, s.tailFrames ?? DEFAULT_TAIL),
    narration: s.narration ?? "",
    name: s.name ?? "",
    quotes: [],
    motion: { zoom: [1, 1.08] as [number, number], pan: "none" as const, tick: false },
    tailFrames: s.tailFrames ?? DEFAULT_TAIL,
  }))
  const aspect = first.video.aspect === "16:9" ? "16:9" : "9:16"
  const sample: PhiloSnapshotManifest = {
    version: 0, pipeline: "philosophy", videoId: first.videoId, aspect, ...philoDimensions(aspect), fps: 30,
    totalFrames: totalFrames(scenes.map((s) => s.durationInFrames)), totalDurationMs: 0, musicAssetId: null, scenes,
  }
  const ids = scenes.flatMap((s) => [s.imageAssetId, s.audioAssetId])
  const assetRows = await prisma.studioAsset.findMany({ where: { id: { in: ids } }, select: { id: true, mime: true } })
  const assets = new Map(assetRows.map((a) => [a.id, a.mime]))
  const snap = { userId: first.video.userId }

  const server = await startEphemeralAssetServer(snap.userId, assets)
  try {
    const serveUrl = await bundle({ entryPoint: path.resolve("src/modules/studio/remotion/index.ts") })
    const outDir = path.resolve("public/layout-previews")
    fs.mkdirSync(outDir, { recursive: true })
    for (const layout of ["fullbleed", "framed"] as const) {
      const inputProps = { ...buildPhiloInputProps(sample, server.baseUrl, { tick: null, logo: null }), layout }
      const composition = await selectComposition({ serveUrl, id: PHILO_COMPOSITION_ID, inputProps })
      await renderMedia({ composition, serveUrl, codec: "h264", outputLocation: path.join(outDir, `${layout}.mp4`), inputProps })
      console.log("done", layout)
    }
  } finally {
    await server.close()
    await prisma.$disconnect()
  }
}
main().catch((e) => { console.error(e); process.exit(1) })
