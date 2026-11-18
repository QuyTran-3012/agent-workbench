import { z } from "zod"

import type { CitCue } from "./cit-client"

const BASE = "https://api.elevenlabs.io/v1"
const MODEL = "eleven_v4"
const TIMEOUT_MS = 120_000
export const ELEVEN_COLLECTION_TITLE = "Youtube"

function normalizeLibraryLanguage(language: string | null | undefined): "en" | "vi" {
  return language?.toLowerCase().startsWith("vi") ? "vi" : "en"
}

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
      language: z.string().nullable().optional(),
      gender: z.enum(["male", "female"]).nullable().optional(),
    })
  ),
})

const CollectionListSchema = z.object({
  collections: z.array(z.object({ collection_id: z.string(), title: z.string() })),
})

const CollectionVoicesSchema = z.object({
  voices: z.array(z.object({
    voice_id: z.string(),
    name: z.string(),
    description: z.string().nullable().optional(),
    labels: z.record(z.string(), z.string()).optional(),
    language: z.string().nullable().optional(),
    preview_url: z.string().nullable().optional(),
    sharing: z.object({ public_owner_id: z.string().nullable().optional() }).nullable().optional(),
  })),
  has_more: z.boolean().optional(),
  next_page_token: z.string().nullable().optional(),
})

const VoiceDetailsSchema = z.object({
  voice_id: z.string(),
  name: z.string().optional(),
  description: z.string().nullable().optional(),
  labels: z.record(z.string(), z.string()).optional(),
  preview_url: z.string().nullable().optional(),
  sharing: z.object({
    public_owner_id: z.string().nullable().optional(),
    language: z.string().nullable().optional(),
  }).nullable().optional(),
})

export type ElevenLibraryVoice = {
  id: string
  ownerId: string | null
  name: string
  gender: "male" | "female"
  description: string | null
  previewUrl: string | null
}

function toCollectionVoice(v: z.infer<typeof CollectionVoicesSchema>["voices"][number]): ElevenLibraryVoice & { language: string } {
  const labels = v.labels ?? {}
  return {
    id: v.voice_id,
    ownerId: v.sharing?.public_owner_id ?? null,
    name: v.name,
    gender: labels.gender === "female" ? "female" : "male",
    description: [labels.accent, labels.use_case, v.description].filter(Boolean).join(", ").slice(0, 200) || null,
    previewUrl: v.preview_url?.startsWith("https://") ? v.preview_url : null,
    language: normalizeLibraryLanguage(v.language ?? labels.language),
  }
}

/** Fetches voices from the user's ElevenLabs collection with the given title. */
export async function fetchElevenCollection(
  input: { title: string; limit: number },
  fetchImpl: typeof fetch = fetch
): Promise<Array<ElevenLibraryVoice & { language: string }>> {
  const { collections } = await parse(await eleven("/voices/collections", fetchImpl), CollectionListSchema)
  const collection = collections.find((item) => item.title.trim().toLowerCase() === input.title.trim().toLowerCase())
  if (!collection) throw new ElevenError("ELEVEN_HTTP_404")

  const voices: Array<ElevenLibraryVoice & { language: string }> = []
  let nextPageToken: string | undefined
  do {
    const q = new URLSearchParams({ page_size: String(Math.min(100, input.limit - voices.length)), collection_id: collection.collection_id })
    if (nextPageToken) q.set("next_page_token", nextPageToken)
    const page = await parse(await eleven(`/../v2/voices?${q}`, fetchImpl), CollectionVoicesSchema)
    voices.push(...page.voices.map(toCollectionVoice))
    nextPageToken = page.has_more && page.next_page_token ? page.next_page_token : undefined
  } while (nextPageToken && voices.length < input.limit)
  return voices.slice(0, input.limit)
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

/** Fetches one public library voice by its ElevenLabs voice ID. */
export async function fetchElevenLibraryVoice(
  voiceId: string,
  fetchImpl: typeof fetch = fetch
): Promise<ElevenLibraryVoice & { language: string }> {
  let detail: z.infer<typeof VoiceDetailsSchema> | null = null
  try {
    detail = await parse(await eleven(`/voices/${encodeURIComponent(voiceId)}`, fetchImpl), VoiceDetailsSchema)
  } catch (error) {
    if (!(error instanceof ElevenError) || !["ELEVEN_HTTP_400", "ELEVEN_HTTP_404", "ELEVEN_HTTP_422"].includes(error.code)) throw error
  }
  if (detail && detail.voice_id === voiceId) {
    const labels = detail.labels ?? {}
    return {
      id: detail.voice_id,
      ownerId: detail.sharing?.public_owner_id ?? null,
      name: detail.name ?? voiceId,
      gender: labels.gender === "female" ? "female" : "male",
      language: normalizeLibraryLanguage(detail.sharing?.language ?? labels.language),
      description: [labels.accent, labels.use_case, detail.description].filter(Boolean).join(", ").slice(0, 200) || null,
      previewUrl: detail.preview_url?.startsWith("https://") ? detail.preview_url : null,
    }
  }
  const q = new URLSearchParams({ page_size: "100", search: voiceId })
  const { voices } = await parse(await eleven(`/shared-voices?${q}`, fetchImpl), LibrarySchema)
  const voice = voices.find((candidate) => candidate.voice_id === voiceId)
  if (!voice) throw new ElevenError("ELEVEN_HTTP_404")
  return {
    id: voice.voice_id,
    ownerId: voice.public_owner_id,
    name: voice.name,
    gender: voice.gender ?? "male",
    language: normalizeLibraryLanguage(voice.language),
    description: [voice.accent, voice.use_case, voice.description].filter(Boolean).join(", ").slice(0, 200) || null,
    previewUrl: voice.preview_url?.startsWith("https://") ? voice.preview_url : null,
  }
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
      // Explicit values: the API defaults make gentle voices drift in pitch and pace between scenes.
      voice_settings: {
        stability: 0.6,
        similarity_boost: 0.8,
        style: 0,
        use_speaker_boost: true,
        speed: Math.min(1.2, Math.max(0.7, input.speed)),
      },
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
