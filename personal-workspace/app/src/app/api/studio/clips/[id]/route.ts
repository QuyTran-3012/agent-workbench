import fs, { createReadStream } from "node:fs"
import { Readable } from "node:stream"

import { getStudioUser } from "@/modules/studio/access"
import { parseRange } from "@/modules/studio/range"
import { clipPath } from "@/modules/studio/storage"
import { prisma } from "@/server/db"

const DEFAULT_HEADERS = {
  "Accept-Ranges": "bytes",
  "Content-Type": "video/mp4",
  "Cache-Control": "private, max-age=3600",
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const user = await getStudioUser()
  if (!user) {
    return new Response("Not Found", { status: 404 })
  }

  const { id } = await context.params
  if (!id || typeof id !== "string") {
    return new Response("Not Found", { status: 404 })
  }

  const clip = await prisma.studioClip.findFirst({
    where: { id, userId: user.id },
  })
  if (!clip || !clip.sceneId) {
    return new Response("Not Found", { status: 404 })
  }

  let filePath: string
  try {
    filePath = clipPath(clip.userId, clip.videoId, clip.sceneId, clip.version)
  } catch {
    return new Response("Not Found", { status: 404 })
  }

  let stat: fs.Stats
  try {
    stat = await fs.promises.stat(filePath)
    if (!stat.isFile()) {
      return new Response("Not Found", { status: 404 })
    }
  } catch {
    return new Response("Not Found", { status: 404 })
  }

  const size = stat.size
  const rangeHeader = request.headers.get("range")
  const parsed = parseRange(rangeHeader, size)

  if (parsed === "unsatisfiable") {
    return new Response(null, {
      status: 416,
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Range": `bytes */${size}`,
      },
    })
  }

  if (parsed !== null) {
    const { start, end } = parsed
    const chunkLength = end - start + 1
    const bodyStream = Readable.toWeb(
      createReadStream(filePath, { start, end }),
    ) as ReadableStream

    return new Response(bodyStream, {
      status: 206,
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Content-Length": String(chunkLength),
      },
    })
  }

  const bodyStream = Readable.toWeb(createReadStream(filePath)) as ReadableStream

  return new Response(bodyStream, {
    status: 200,
    headers: {
      ...DEFAULT_HEADERS,
      "Content-Length": String(size),
    },
  })
}
