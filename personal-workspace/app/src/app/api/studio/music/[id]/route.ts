import { getStudioUser } from "@/modules/studio/access"
import { parseRange } from "@/modules/studio/range"
import { prisma } from "@/server/db"

/** Nghe thử nhạc nền có sẵn (file nằm trong DB). */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  if (!(await getStudioUser())) return new Response("Not Found", { status: 404 })
  const { id } = await context.params
  const track = id ? await prisma.studioMusicTrack.findUnique({ where: { id } }) : null
  if (!track) return new Response("Not Found", { status: 404 })

  const data = track.data
  const size = data.byteLength
  const headers = { "Content-Type": track.mime, "Cache-Control": "private, max-age=3600", "Accept-Ranges": "bytes" }
  const range = parseRange(request.headers.get("range"), size)
  if (range === "unsatisfiable") return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${size}` } })
  if (range) {
    return new Response(data.subarray(range.start, range.end + 1), {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${range.start}-${range.end}/${size}`, "Content-Length": String(range.end - range.start + 1) },
    })
  }
  return new Response(data, { headers: { ...headers, "Content-Length": String(size) } })
}
