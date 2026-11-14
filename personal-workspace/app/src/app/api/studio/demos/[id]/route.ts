import fs, { createReadStream } from "node:fs"
import { Readable } from "node:stream"
import { getStudioUser } from "@/modules/studio/access"
import { formatContentDisposition } from "@/modules/studio/demo-filename"
import { parseRange } from "@/modules/studio/range"
import { prisma } from "@/server/db"

const DEFAULT_HEADERS = {
  "Accept-Ranges": "bytes",
  "Content-Type": "video/mp4",
  "Cache-Control": "private, max-age=3600",
}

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

  const demo = await prisma.studioDemoRender.findFirst({
    where: { id, userId: user.id },
    include: {
      snapshot: { select: { version: true } },
      video: { select: { name: true } },
    },
  })

  if (!demo || demo.status !== "completed" || !demo.filePath) {
    return new Response("Not Found", { status: 404 })
  }

  let stat: fs.Stats
  try {
    stat = await fs.promises.stat(demo.filePath)
    if (!stat.isFile()) {
      return new Response("Not Found", { status: 404 })
    }
  } catch {
    return new Response("Not Found", { status: 404 })
  }

  const size = stat.size
  const url = new URL(request.url)
  const isDownload = url.searchParams.get("download") === "1"
  const disposition = formatContentDisposition(
    isDownload ? "attachment" : "inline",
    demo.video.name,
    demo.snapshot.version
  )

  const headers = {
    ...DEFAULT_HEADERS,
    "Content-Disposition": disposition,
  }

  const rangeHeader = request.headers.get("range")
  const parsed = parseRange(rangeHeader, size)

  if (parsed === "unsatisfiable") {
    return new Response(null, {
      status: 416,
      headers: {
        ...headers,
        "Content-Range": `bytes */${size}`,
      },
    })
  }

  if (parsed !== null) {
    const { start, end } = parsed
    const chunkLength = end - start + 1
    const bodyStream = Readable.toWeb(
      createReadStream(demo.filePath, { start, end })
    ) as ReadableStream

    return new Response(bodyStream, {
      status: 206,
      headers: {
        ...headers,
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Content-Length": String(chunkLength),
      },
    })
  }

  const bodyStream = Readable.toWeb(createReadStream(demo.filePath)) as ReadableStream

  return new Response(bodyStream, {
    status: 200,
    headers: {
      ...headers,
      "Content-Length": String(size),
    },
  })
}
