import "dotenv/config"
import fs from "node:fs/promises"
import path from "node:path"
import { randomUUID } from "node:crypto"

import { prisma } from "../src/server/db"
import { sniffAudio } from "../src/modules/studio/assets"

const AUDIO_MAX_BYTES = 20 * 1024 * 1024

type ManifestTrack = {
  title: string
  page_url: string
  path: string
  filename: string
}

type Manifest = {
  situation?: string | null
  tracks?: ManifestTrack[]
}

function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

async function manifestFiles(root: string): Promise<string[]> {
  const entries = await fs.readdir(root, { withFileTypes: true })
  const result: string[] = []
  for (const entry of entries) {
    const fullPath = path.join(root, entry.name)
    if (entry.isDirectory()) result.push(...await manifestFiles(fullPath))
    else if (entry.isFile() && entry.name === "manifest.json") result.push(fullPath)
  }
  return result
}

async function main(): Promise<void> {
  const root = path.resolve(process.argv[2] ?? "../downloads/pixabay-music")
  const manifests = await manifestFiles(root)
  if (manifests.length === 0) throw new Error(`Không tìm thấy manifest.json trong ${root}`)

  let imported = 0
  for (const manifestPath of manifests) {
    const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8")) as Manifest
    const situation = manifest.situation?.trim()
    if (!situation) throw new Error(`Manifest thiếu situation: ${manifestPath}`)
    for (const track of manifest.tracks ?? []) {
      const filePath = path.isAbsolute(track.path)
        ? track.path
        : path.resolve(root, "..", "..", track.path)
      const bytes = new Uint8Array(await fs.readFile(filePath))
      if (bytes.byteLength > AUDIO_MAX_BYTES) {
        throw new Error(`File vượt giới hạn 20 MB: ${filePath}`)
      }
      const mime = sniffAudio(bytes)
      if (!mime) throw new Error(`Không nhận diện được audio: ${filePath}`)
      const sourceSlug = track.page_url.split("/").filter(Boolean).at(-1) ?? slugify(track.title)
      const slug = `${slugify(situation)}-${slugify(sourceSlug)}`.slice(0, 190)
      await prisma.studioMusicTrack.upsert({
        where: { slug },
        create: {
          id: randomUUID(),
          slug,
          name: track.title,
          situation,
          mime,
          size: bytes.byteLength,
          data: bytes,
        },
        update: {
          name: track.title,
          situation,
          mime,
          size: bytes.byteLength,
          data: bytes,
        },
      })
      imported += 1
      console.log(`Đã nhập [${situation}] ${track.title}`)
    }
  }
  console.log(`Hoàn tất: ${imported} track từ ${manifests.length} manifest`)
}

try {
  await main()
} finally {
  await prisma.$disconnect()
}
