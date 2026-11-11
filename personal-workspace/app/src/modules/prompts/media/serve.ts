import fs, { createReadStream } from "node:fs"
import { Readable } from "node:stream"
import type { PrismaClient } from "@/generated/prisma/client"
import { prisma } from "@/server/db"

import { getPromptsReader, type PromptsAccessViewer } from "@/modules/prompts/access"
import { parseHttpRange } from "./range"
import { resolveManagedMediaFilePath } from "./storage"

export type HandleMediaRequestOptions = {
  viewer?: PromptsAccessViewer | null
  db?: PrismaClient
  customRoot?: string
  isHead?: boolean
}

export async function handleMediaRequest(
  request: Request,
  assetId: string,
  options: HandleMediaRequestOptions = {}
): Promise<Response> {
  // 1. Authorization: verify user has prompts read permission (resources module or admin).
  // Zero data leakage: unauthenticated or unauthorized requests receive 404.
  const viewer =
    options.viewer !== undefined
      ? options.viewer
      : await getPromptsReader()

  if (!viewer) {
    return new Response("Not Found", { status: 404 })
  }

  if (!assetId || typeof assetId !== "string") {
    return new Response("Not Found", { status: 404 })
  }

  // 2. Query MediaAsset: must exist and have status 'ready'.
  // Unpromoted or missing assets receive 404 without leaking metadata.
  const db = options.db ?? prisma
  const asset = await db.mediaAsset.findUnique({
    where: { id: assetId },
    select: {
      id: true,
      storageKey: true,
      mimeType: true,
      mediaKind: true,
      status: true,
    },
  })

  if (!asset || asset.status !== "ready") {
    return new Response("Not Found", { status: 404 })
  }

  // 3. Resolve path safely within managed media root.
  let filePath: string
  try {
    filePath = resolveManagedMediaFilePath(asset.storageKey, options.customRoot)
  } catch {
    return new Response("Not Found", { status: 404 })
  }

  // 4. Stat file on filesystem.
  let stat: fs.Stats
  try {
    stat = await fs.promises.stat(/* turbopackIgnore: true */ filePath)
    if (!stat.isFile()) {
      return new Response("Not Found", { status: 404 })
    }
  } catch {
    return new Response("Not Found", { status: 404 })
  }

  const size = stat.size
  const mimeType =
    asset.mimeType ||
    (asset.mediaKind === "video" ? "video/mp4" : "image/jpeg")

  const defaultHeaders: Record<string, string> = {
    "Content-Type": mimeType,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
  }

  const rangeHeader = request.headers.get("range")
  const parsedRange = parseHttpRange(rangeHeader, size)

  // 5. Handle HTTP 416 Range Not Satisfiable.
  if (parsedRange === "unsatisfiable") {
    return new Response(null, {
      status: 416,
      headers: {
        ...defaultHeaders,
        "Content-Range": `bytes */${size}`,
      },
    })
  }

  // 6. Handle HTTP 206 Partial Content (Video Seek / Range Request).
  if (parsedRange !== null) {
    const { start, end } = parsedRange
    const chunkLength = end - start + 1
    const headers = {
      ...defaultHeaders,
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Content-Length": String(chunkLength),
    }

    if (options.isHead) {
      return new Response(null, { status: 206, headers })
    }

    const bodyStream = Readable.toWeb(
      createReadStream(/* turbopackIgnore: true */ filePath, { start, end })
    ) as ReadableStream

    return new Response(bodyStream, { status: 206, headers })
  }

  // 7. Handle HTTP 200 Full Content.
  const headers = {
    ...defaultHeaders,
    "Content-Length": String(size),
  }

  if (options.isHead) {
    return new Response(null, { status: 200, headers })
  }

  const bodyStream = Readable.toWeb(
    createReadStream(/* turbopackIgnore: true */ filePath)
  ) as ReadableStream

  return new Response(bodyStream, { status: 200, headers })
}
