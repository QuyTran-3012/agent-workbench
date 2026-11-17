import { z } from "zod"

import type { CitCue } from "./cit-client"

const BASE = "https://api.elevenlabs.io/v1"
const MODEL = "eleven_multilingual_v2"
const TIMEOUT_MS = 120_000

export type ElevenErrorCode = "ELEVEN_NO_KEY" | "ELEVEN_UNAVAILABLE" | "ELEVEN_BAD_RESPONSE" | `ELEVEN_HTTP_${number}`

export class ElevenError extends Error {
  code: ElevenErrorCode
  constructor(code: ElevenErrorCode) {
    super(code)
    this.name = "ElevenError"
    this.code = code
  }
}

export function elevenConfigured(): boolean {
  return !!process.env.ELEVENLABS_API_KEY
}

async function eleven(path: string, fetchImpl: typeof fetch, init: RequestInit = {}): Promise<Response> {
  const key = process.env.ELEVENLABS_API_KEY
  if (!key) throw new ElevenError("ELEVEN_NO_KEY")
  let res: Response
  try {
    res = await fetchImpl(`${BASE}${path}`, {
      ...init,
      headers: { "xi-api-key": key, "Content-Type": "application/json", ...init.headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    throw new ElevenError("ELEVEN_UNAVAILABLE")
  }
  if (!res.ok) throw new ElevenError(`ELEVEN_HTTP_${res.status}`)
  return res
}

async function parse<T>(res: Response, schema: z.ZodType<T>): Promise<T> {
  try {
    return schema.parse(await res.json())
  } catch {
    throw new ElevenError("ELEVEN_BAD_RESPONSE")
  }
}

const LibrarySchema = z.object({
  voices: z.array(
    z.object({
      voice_id: z.string(),
      public_owner_id: z.string(),
      name: z.string(),
      description: z.string().nullable().optional(),
      accent: z.string().nullable().optional(),
      use_case: z.string().nullable().optional(),
      preview_url: z.string().nullable().optional(),
    })
  ),
})

export type ElevenLibraryVoice = {
  id: string
  ownerId: string
  name: string
  gender: "male" | "female"
  description: string | null
  previewUrl: string | null
}

/** Most used voices of the public library for one language and gender. */
export async function fetchElevenLibrary(
  input: { language: string; gender: "male" | "female"; limit: number },
  fetchImpl: typeof fetch = fetch
): Promise<ElevenLibraryVoice[]> {
  const q = new URLSearchParams({
    page_size: String(input.limit),
    language: input.language,
    gender: input.gender,
    sort: "usage_character_count_1y",
  })
  const { voices } = await parse(await eleven(`/shared-voices?${q}`, fetchImpl), LibrarySchema)
  return voices.map((v) => ({
    id: v.voice_id,
    ownerId: v.public_owner_id,
    name: v.name,
    gender: input.gender,
    description: [v.accent, v.use_case, v.description].filter(Boolean).join(", ").slice(0, 200) || null,
    previewUrl: v.preview_url?.startsWith("https://") ? v.preview_url : null,
  }))
}

/** Adds a library voice to the account so it can be used for text-to-speech. */
export async function addElevenLibraryVoice(
  input: { ownerId: string; voiceId: string; name: string },
  fetchImpl: typeof fetch = fetch
): Promise<void> {
  await eleven(`/voices/add/${encodeURIComponent(input.ownerId)}/${encodeURIComponent(input.voiceId)}`, fetchImpl, {
    method: "POST",
    body: JSON.stringify({ new_name: input.name.slice(0, 100) }),
  })
}

const GenerateSchema = z.object({
  audio_base64: z.string().min(1),
  alignment: z.object({
    characters: z.array(z.string()),
    character_start_times_seconds: z.array(z.number()),
    character_end_times_seconds: z.array(z.number()),
  }),
})

/** Group character timings into sentence cues; the cue texts joined equal the input text. */
export function alignmentToCues(a: z.infer<typeof GenerateSchema>["alignment"]): CitCue[] {
  const cues: CitCue[] = []
  let text = ""
  let start = 0
  a.characters.forEach((ch, i) => {
    if (!text) start = a.character_start_times_seconds[i] ?? 0
    text += ch
    if (/[.!?…]/.test(ch) && /\s|$/.test(a.characters[i + 1] ?? " ")) {
      cues.push({ start, end: a.character_end_times_seconds[i] ?? start, text })
      text = ""
    }
  })
  if (text.trim()) cues.push({ start, end: a.character_end_times_seconds.at(-1) ?? start, text })
  return cues
}

export async function generateElevenWithSubtitles(
  input: { text: string; voiceId: string; speed: number },
  fetchImpl: typeof fetch = fetch
): Promise<{ audio: Buffer; format: "mp3"; durationSeconds: number; cues: CitCue[] }> {
  const res = await eleven(`/text-to-speech/${encodeURIComponent(input.voiceId)}/with-timestamps?output_format=mp3_44100_128`, fetchImpl, {
    method: "POST",
    body: JSON.stringify({
      text: input.text,
      model_id: MODEL,
      voice_settings: { speed: Math.min(1.2, Math.max(0.7, input.speed)) },
    }),
  })
  const data = await parse(res, GenerateSchema)
  return {
    audio: Buffer.from(data.audio_base64, "base64"),
    format: "mp3",
    durationSeconds: data.alignment.character_end_times_seconds.at(-1) ?? 0,
    cues: alignmentToCues(data.alignment),
  }
}

export async function fetchElevenPreview(previewUrl: string, fetchImpl: typeof fetch = fetch): Promise<Response> {
  if (!previewUrl.startsWith("https://")) throw new ElevenError("ELEVEN_BAD_RESPONSE")
  let res: Response
  try {
    res = await fetchImpl(previewUrl, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  } catch {
    throw new ElevenError("ELEVEN_UNAVAILABLE")
  }
  if (!res.ok) throw new ElevenError(`ELEVEN_HTTP_${res.status}`)
  return res
}
