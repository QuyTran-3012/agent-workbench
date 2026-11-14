import fs from "node:fs/promises"

import { getStudioUser } from "@/modules/studio/access"
import { parseRange } from "@/modules/studio/range"
import { assetPath } from "@/modules/studio/storage"
import { prisma } from "@/server/db"

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const user = await getStudioUser()
  if (!user) {
    return new Response("Not Found", { status: 404 })
  }

  const { id } = await context.params
  if (!id || typeof id !== "string") {
    return new Response("Not Found", { status: 404 })
  }

  const asset = await prisma.studioAsset.findFirst({
    where: { id, userId: user.id },
  })
  if (!asset) {
    return new Response("Not Found", { status: 404 })
  }

  try {
    const filePath = assetPath(user.id, asset.id)
    const fileBuffer = await fs.readFile(filePath)
    const size = fileBuffer.byteLength
    const headers = {
      "Content-Type": asset.mime,
      "Cache-Control": "private, max-age=3600",
      "Accept-Ranges": "bytes",
    }

    // shortcut: whole file is read into memory (assets are <= 20 MB), stream if that limit grows.
    const range = parseRange(request.headers.get("range"), size)
    if (range === "unsatisfiable") {
      return new Response(null, {
        status: 416,
        headers: { ...headers, "Content-Range": `bytes */${size}` },
      })
    }
    if (range) {
      const chunk = fileBuffer.subarray(range.start, range.end + 1)
      return new Response(chunk, {
        status: 206,
        headers: {
          ...headers,
          "Content-Range": `bytes ${range.start}-${range.end}/${size}`,
          "Content-Length": String(chunk.byteLength),
        },
      })
    }
    return new Response(fileBuffer, { status: 200, headers })
  } catch {
    return new Response("Not Found", { status: 404 })
  }
}
