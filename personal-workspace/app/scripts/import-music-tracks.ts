import "dotenv/config"
import fs from "node:fs/promises"
import path from "node:path"
import { prisma } from "../src/server/db"
import { sniffAudio } from "../src/modules/studio/assets"

// Nhạc nền đã dùng trong youtube-channel/remotion/public; file trùng nội dung giữa các tập chỉ nhập một lần.
const ROOT = path.resolve(import.meta.dirname, "../../../youtube-channel/remotion/public")
const TRACKS = [
  { slug: "thoughtful-cinematic", name: "Thoughtful Cinematic (tập 01, 06)", file: "tach-tra-tap-01/music.mp3" },
  { slug: "piano-sad", name: "Piano buồn (tập 03)", file: "tach-tra-tap-03/music.mp3" },
  { slug: "ambient-04", name: "Nhạc nền êm (tập 04, 05)", file: "tach-tra-tap-04/music.mp3" },
]

try {
  for (const t of TRACKS) {
    const data = new Uint8Array(await fs.readFile(path.join(ROOT, t.file)))
    const mime = sniffAudio(data)
    if (!mime) throw new Error(`Không phải file audio: ${t.file}`)
    const row = { name: t.name, mime, size: data.byteLength, data }
    await prisma.studioMusicTrack.upsert({ where: { slug: t.slug }, create: { slug: t.slug, ...row }, update: row })
    console.log(`Đã nhập ${t.name} (${(data.byteLength / 1048576).toFixed(1)} MB)`)
  }
} catch (e) {
  console.error("Nhập nhạc thất bại:", e instanceof Error ? e.message : e)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
