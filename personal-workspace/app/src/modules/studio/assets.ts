import { randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"

import { prisma } from "@/server/db"
import { assetPath } from "./storage"

export const IMAGE_MAX_BYTES = 5 * 1024 * 1024 // 5 MB

export const AUDIO_MAX_BYTES = 20 * 1024 * 1024 // 20 MB

export function sniffAudio(
  bytes: Uint8Array
): "audio/mpeg" | "audio/wav" | "audio/mp4" | null {
  const at = (i: number, s: string) =>
    bytes.byteLength >= i + s.length &&
    [...s].every((c, k) => bytes[i + k] === c.charCodeAt(0))

  if (at(0, "ID3")) return "audio/mpeg"
  if (bytes.byteLength >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) {
    return "audio/mpeg"
  }
  if (at(0, "RIFF") && at(8, "WAVE")) return "audio/wav"
  if (at(4, "ftyp")) return "audio/mp4"
  return null
}

export function sniffImage(
  bytes: Uint8Array
): "image/png" | "image/jpeg" | "image/webp" | null {
  if (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png"
  }

  if (
    bytes.byteLength >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg"
  }

  if (
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp"
  }

  return null
}

export async function saveImageAsset(
  userId: string,
  bytes: Uint8Array
): Promise<
  { ok: true; assetId: string } | { ok: false; code: "INVALID_IMAGE" | "TOO_LARGE" }
> {
  if (bytes.byteLength === 0) {
    return { ok: false, code: "INVALID_IMAGE" }
  }

  if (bytes.byteLength > IMAGE_MAX_BYTES) {
    return { ok: false, code: "TOO_LARGE" }
  }

  const mime = sniffImage(bytes)
  if (!mime) {
    return { ok: false, code: "INVALID_IMAGE" }
  }

  const assetId = randomUUID()
  const dest = assetPath(userId, assetId)

  await fs.mkdir(path.dirname(dest), { recursive: true })
  await fs.writeFile(dest, bytes)

  try {
    await prisma.studioAsset.create({
      data: {
        id: assetId,
        userId,
        kind: "image",
        mime,
        size: bytes.byteLength,
      },
    })
  } catch (error) {
    await fs.rm(dest, { force: true }).catch(() => {})
    throw error
  }

  return { ok: true, assetId }
}

export async function saveAudioAsset(
  userId: string,
  bytes: Uint8Array
): Promise<
  { ok: true; assetId: string; mime: string } | { ok: false; code: "INVALID_AUDIO" | "TOO_LARGE" }
> {
  if (bytes.byteLength === 0) return { ok: false, code: "INVALID_AUDIO" }
  if (bytes.byteLength > AUDIO_MAX_BYTES) return { ok: false, code: "TOO_LARGE" }
  const mime = sniffAudio(bytes)
  if (!mime) return { ok: false, code: "INVALID_AUDIO" }

  const assetId = randomUUID()
  const dest = assetPath(userId, assetId)
  await fs.mkdir(path.dirname(dest), { recursive: true })
  await fs.writeFile(dest, bytes)
  try {
    await prisma.studioAsset.create({
      data: { id: assetId, userId, kind: "audio", mime, size: bytes.byteLength },
    })
  } catch (error) {
    await fs.rm(dest, { force: true }).catch(() => {})
    throw error
  }
  return { ok: true, assetId, mime }
}

export async function deleteAssetFileAndRecord(
  userId: string,
  assetId: string
): Promise<void> {
  await prisma.studioAsset.deleteMany({
    where: { id: assetId, userId },
  })

  try {
    const dest = assetPath(userId, assetId)
    await fs.rm(dest, { force: true })
  } catch {
    // Ignore errors if file already deleted or inaccessible
  }
}
