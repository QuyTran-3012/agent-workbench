import { z } from "zod"

export function citBaseUrl(): string {
  return process.env.CIT_TTS_URL || "http://127.0.0.1:8001"
}

export type CitErrorCode = "CIT_UNAVAILABLE" | "CIT_BAD_RESPONSE" | `CIT_HTTP_${number}`

export class CitError extends Error {
  code: CitErrorCode
  constructor(code: CitErrorCode, message?: string) {
    super(message ?? code)
    this.name = "CitError"
    this.code = code
  }
}

export type CitCue = { start: number; end: number; text: string }

// Shape of GET /voices in services/cit-voice/apps/web_stream.py.
const VoiceSchema = z.object({
  id: z.string(),
  name: z.string(),
  gender: z.enum(["male", "female", "neutral"]),
  region: z.string().nullable().optional(),
  description: z.string().optional(),
  isCloned: z.boolean().optional(),
  featured: z.boolean().optional(),
  language: z.string().optional(),
})
export type CitVoice = z.infer<typeof VoiceSchema>

// Shape of POST /api/tts/generate-with-subtitles.
const GenerateSchema = z.object({
  audio_base64: z.string().min(1),
  format: z.enum(["mp3", "wav"]),
  duration_seconds: z.number(),
  cues: z.array(z.object({ start: z.number(), end: z.number(), text: z.string() })),
})

const TIMEOUT_MS = 300_000

async function citFetch(
  path: string,
  fetchImpl: typeof fetch,
  init?: RequestInit,
  timeoutMs = TIMEOUT_MS
): Promise<Response> {
  let res: Response
  try {
    res = await fetchImpl(`${citBaseUrl()}${path}`, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch {
    throw new CitError("CIT_UNAVAILABLE")
  }
  if (!res.ok) throw new CitError(`CIT_HTTP_${res.status}`)
  return res
}

async function parseJson<T>(res: Response, schema: z.ZodType<T>): Promise<T> {
  try {
    return schema.parse(await res.json())
  } catch {
    throw new CitError("CIT_BAD_RESPONSE")
  }
}

export async function fetchCitVoices(
  fetchImpl: typeof fetch = fetch,
  timeoutMs = TIMEOUT_MS
): Promise<CitVoice[]> {
  return parseJson(await citFetch("/voices", fetchImpl, undefined, timeoutMs), z.array(VoiceSchema))
}

export async function generateWithSubtitles(
  input: { text: string; voiceId: string; speed: number },
  fetchImpl: typeof fetch = fetch
): Promise<{ audio: Buffer; format: "mp3" | "wav"; durationSeconds: number; cues: CitCue[] }> {
  const res = await citFetch("/api/tts/generate-with-subtitles", fetchImpl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: input.text,
      voice_id: input.voiceId,
      speed: input.speed,
      format: "mp3",
    }),
  })
  const data = await parseJson(res, GenerateSchema)
  return {
    audio: Buffer.from(data.audio_base64, "base64"),
    format: data.format,
    durationSeconds: data.duration_seconds,
    cues: data.cues,
  }
}

export async function fetchCitPreview(
  voiceId: string,
  fetchImpl: typeof fetch = fetch
): Promise<Response> {
  return citFetch(`/api/voices/preview?voice_id=${encodeURIComponent(voiceId)}`, fetchImpl)
}
