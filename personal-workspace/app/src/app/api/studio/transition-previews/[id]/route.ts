import fs from "node:fs"
import { getStudioUser } from "@/modules/studio/access"
import { fileBody } from "@/modules/studio/file-stream"
import { transitionPreviewPath } from "@/modules/studio/philosophy/transition-previews"
import { parseRange } from "@/modules/studio/range"

const DEFAULT_HEADERS = {
  "Accept-Ranges": "bytes",
  "Content-Type": "video/mp4",
  "Cache-Control": "private, max-age=3600",
}

/** Phục vụ clip xem trước chuyển cảnh từ storage chung cho người dùng đã đăng nhập Studio. */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  if (!(await getStudioUser())) {
    return new Response("Not Found", { status: 404 })
  }

  const { id } = await context.params
  const filePath = id ? transitionPreviewPath(id) : null
  if (!filePath) {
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
  const range = parseRange(request.headers.get("range"), size)
  if (range === "unsatisfiable") {
    return new Response(null, {
      status: 416,
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Range": `bytes */${size}`,
      },
    })
  }

  if (range !== null) {
    const { start, end } = range
    return new Response(fileBody(filePath, request.signal, { start, end }), {
      status: 206,
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Range": `bytes ${start}-${end}/${size}`,
        "Content-Length": String(end - start + 1),
      },
    })
  }

  return new Response(fileBody(filePath, request.signal), {
    status: 200,
    headers: {
      ...DEFAULT_HEADERS,
      "Content-Length": String(size),
    },
  })
}
