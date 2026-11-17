import { getStudioUser } from "@/modules/studio/access"
import { fetchCitPreview } from "@/modules/studio/philosophy/cit-client"
import { fetchElevenPreview } from "@/modules/studio/philosophy/elevenlabs-client"
import { prisma } from "@/server/db"

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<Response> {
  const user = await getStudioUser()
  if (!user) return new Response("Not Found", { status: 404 })

  const { id } = await context.params
  const voice = id ? await prisma.studioVoice.findUnique({ where: { id }, select: { id: true, engine: true, previewUrl: true } }) : null
  if (!voice) return new Response("Not Found", { status: 404 })

  try {
    const upstream = await (voice.engine === "elevenlabs" ? fetchElevenPreview(voice.previewUrl ?? "") : fetchCitPreview(voice.id))
    return new Response(upstream.body, {
      headers: {
        "Content-Type": upstream.headers.get("content-type") ?? "audio/mpeg",
        "Cache-Control": "private, max-age=3600",
      },
    })
  } catch {
    return new Response("Voice service unavailable", { status: 502 })
  }
}
